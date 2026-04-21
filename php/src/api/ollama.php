<?php
require_once __DIR__ . '/db.php';
cors();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_err('POST 메서드만 지원합니다.', 405);
}

// ──────────────────────────────────────────────
//  POST /api/ollama.php
//  Body: { goal, days_per_week, user_id? }
//  Ollama(llama3.2)에 주간 루틴 추천 요청 후 JSON 반환
// ──────────────────────────────────────────────
$b = body();

if (empty($b['goal']))         json_err('goal 이 필요합니다.');
if (empty($b['days_per_week'])) json_err('days_per_week 가 필요합니다.');

$goal         = trim($b['goal']);
$days_per_week = (int)$b['days_per_week'];

if ($days_per_week < 1 || $days_per_week > 7) {
    json_err('days_per_week 는 1~7 사이 정수여야 합니다.');
}

// DB에서 사용 가능한 운동 목록 가져오기
$exercises = get_pdo()
    ->query('SELECT id, name, category, muscle_group FROM exercises ORDER BY id')
    ->fetchAll();

$exercise_list = implode("\n", array_map(
    fn($e) => "- [{$e['id']}] {$e['name']} ({$e['category']}, {$e['muscle_group']})",
    $exercises
));

// ── 프롬프트 구성 ────────────────────────────────
$prompt = <<<PROMPT
You are a professional fitness coach. Create a weekly workout routine in JSON format only.

User goal: {$goal}
Training days per week: {$days_per_week}

Available exercises (use ONLY these exercise IDs):
{$exercise_list}

Return ONLY a valid JSON object with this exact structure (no markdown, no explanation):
{
  "routine_name": "string",
  "goal_summary": "string (1~2 sentences)",
  "weekly_plan": [
    {
      "day": "Day 1",
      "focus": "string (e.g. Chest and Triceps)",
      "exercises": [
        {
          "exercise_id": <integer>,
          "exercise_name": "string",
          "sets": <integer>,
          "reps": <integer>,
          "weight_kg": <number, 0 for bodyweight>
        }
      ]
    }
  ]
}
PROMPT;

// ── Ollama API 호출 ──────────────────────────────
$ollama_host = getenv('OLLAMA_HOST') ?: 'http://ollama:11434';
$endpoint    = rtrim($ollama_host, '/') . '/api/generate';

$payload = json_encode([
    'model'  => 'llama3.2',
    'prompt' => $prompt,
    'stream' => false,
    'options' => [
        'temperature' => 0.7,
        'num_predict' => 2048,
    ],
]);

$ch = curl_init($endpoint);
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $payload,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
    CURLOPT_TIMEOUT        => 120,           // llama3.2 추론 시간 고려
    CURLOPT_CONNECTTIMEOUT => 10,
]);

$raw      = curl_exec($ch);
$curl_err = curl_error($ch);
$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($curl_err) {
    json_err("Ollama 연결 실패: {$curl_err}", 502);
}
if ($http_code !== 200) {
    json_err("Ollama 응답 오류 (HTTP {$http_code})", 502);
}

// ── Ollama 응답 파싱 ─────────────────────────────
$ollama_resp = json_decode($raw, true);
if (!isset($ollama_resp['response'])) {
    json_err('Ollama 응답 형식이 올바르지 않습니다.', 502);
}

$text = trim($ollama_resp['response']);

// 모델이 마크다운 코드블록으로 감쌌을 경우 제거
$text = preg_replace('/^```(?:json)?\s*/i', '', $text);
$text = preg_replace('/\s*```$/', '', $text);
$text = trim($text);

// JSON 추출 (앞뒤 쓰레기 문자 제거)
$start = strpos($text, '{');
$end   = strrpos($text, '}');
if ($start === false || $end === false) {
    json_err('AI 응답에서 JSON을 추출할 수 없습니다.', 502);
}
$json_str = substr($text, $start, $end - $start + 1);

$routine = json_decode($json_str, true);
if (json_last_error() !== JSON_ERROR_NONE) {
    json_err('AI 응답 JSON 파싱 실패: ' . json_last_error_msg(), 502);
}

// ── exercise_id 유효성 검증 + 한글 이름 교체 ────
// id를 정수 키로 통일
$valid_ids   = [];
$korean_name = [];
foreach ($exercises as $e) {
    $id = (int)$e['id'];
    $valid_ids[$id]   = $id;
    $korean_name[$id] = $e['name'];
}

foreach ($routine['weekly_plan'] ?? [] as $day_idx => &$day) {
    // "Day 1", "Day1", "day 1" 등 모두 처리
    $day['day'] = ($day_idx + 1) . '일차';

    $day_muscles = [];
    foreach ($day['exercises'] ?? [] as $ex_idx => &$ex) {
        $eid = (int)($ex['exercise_id'] ?? 0);
        if (!isset($valid_ids[$eid])) {
            unset($day['exercises'][$ex_idx]);
        } else {
            $ex['exercise_id']   = $eid;
            $ex['exercise_name'] = $korean_name[$eid];
            $ex['sets']          = (int)($ex['sets'] ?? 3);
            $ex['reps']          = (int)($ex['reps'] ?? 10);
            $ex['weight_kg']     = (float)($ex['weight_kg'] ?? 0);
            $day_muscles[] = $korean_name[$eid];
        }
    }
    $day['exercises'] = array_values($day['exercises']);
    // focus를 해당 날의 운동 이름으로 자동 생성
    $day['focus'] = implode(', ', array_slice($day_muscles, 0, 3)) . (count($day_muscles) > 3 ? ' 외' : '');
}
unset($day, $ex);

// ── routine_name / goal_summary 한글 템플릿 ──────
$goal_map = [
    '체중 감량 및 지방 연소' => ['다이어트 루틴', '지방 연소와 체중 감량을 위한 유산소 중심 프로그램입니다.'],
    '근력 증가 및 근육량 향상' => ['근력 강화 루틴', '근육량 증가와 최대 근력 향상을 위한 웨이트 중심 프로그램입니다.'],
    '체력 유지 및 전반적인 건강' => ['건강 유지 루틴', '전반적인 체력과 건강 유지를 위한 균형 잡힌 프로그램입니다.'],
];
if (isset($goal_map[$goal])) {
    $routine['routine_name'] = $goal_map[$goal][0] . " ({$days_per_week}일)";
    $routine['goal_summary'] = $goal_map[$goal][1];
}

json_ok([
    'routine'      => $routine,
    'model'        => $ollama_resp['model']        ?? 'llama3.2',
    'eval_duration'=> $ollama_resp['eval_duration'] ?? null,
]);
