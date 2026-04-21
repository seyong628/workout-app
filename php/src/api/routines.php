<?php
require_once __DIR__ . '/db.php';
cors();

$method = $_SERVER['REQUEST_METHOD'];

// ──────────────────────────────────────────────
//  GET /api/routines.php?user_id=1[&routine_id=5]
//  루틴 목록 조회 (routine_id 지정 시 해당 루틴의 운동 목록 포함)
// ──────────────────────────────────────────────
if ($method === 'GET') {
    $user_id    = filter_input(INPUT_GET, 'user_id',    FILTER_VALIDATE_INT);
    $routine_id = filter_input(INPUT_GET, 'routine_id', FILTER_VALIDATE_INT);

    if (!$user_id) json_err('user_id 파라미터가 필요합니다.');

    if ($routine_id) {
        // 특정 루틴의 운동 목록 조회
        $sql = '
            SELECT r.id AS routine_id, r.name AS routine_name, r.ai_generated, r.created_at,
                   e.id AS exercise_id, e.name AS exercise_name, e.category, e.muscle_group,
                   re.sets, re.reps, re.weight
            FROM   routines r
            JOIN   routine_exercises re ON re.routine_id = r.id
            JOIN   exercises e          ON e.id          = re.exercise_id
            WHERE  r.id = :rid AND r.user_id = :uid
            ORDER  BY e.id ASC
        ';
        $stmt = get_pdo()->prepare($sql);
        $stmt->execute([':rid' => $routine_id, ':uid' => $user_id]);
        $rows = $stmt->fetchAll();

        if (empty($rows)) json_err('루틴을 찾을 수 없습니다.', 404);

        // 루틴 메타 + 운동 목록으로 재구성
        $result = [
            'routine_id'   => $rows[0]['routine_id'],
            'routine_name' => $rows[0]['routine_name'],
            'ai_generated' => (bool)$rows[0]['ai_generated'],
            'created_at'   => $rows[0]['created_at'],
            'exercises'    => array_map(fn($r) => [
                'exercise_id'   => $r['exercise_id'],
                'exercise_name' => $r['exercise_name'],
                'category'      => $r['category'],
                'muscle_group'  => $r['muscle_group'],
                'sets'          => (int)$r['sets'],
                'reps'          => (int)$r['reps'],
                'weight'        => (float)$r['weight'],
            ], $rows),
        ];

        json_ok($result);
    }

    // 루틴 목록만 조회
    $sql = '
        SELECT r.id, r.name, r.ai_generated, r.created_at,
               COUNT(re.exercise_id) AS exercise_count
        FROM   routines r
        LEFT   JOIN routine_exercises re ON re.routine_id = r.id
        WHERE  r.user_id = :uid
        GROUP  BY r.id
        ORDER  BY r.created_at DESC
    ';
    $stmt = get_pdo()->prepare($sql);
    $stmt->execute([':uid' => $user_id]);

    $rows = array_map(function ($r) {
        $r['ai_generated']   = (bool)$r['ai_generated'];
        $r['exercise_count'] = (int)$r['exercise_count'];
        return $r;
    }, $stmt->fetchAll());

    json_ok($rows);
}

// ──────────────────────────────────────────────
//  POST /api/routines.php
//  루틴 저장
//  Body: {
//    user_id, name, ai_generated?,
//    exercises: [{ exercise_id, sets, reps, weight }, ...]
//  }
// ──────────────────────────────────────────────
if ($method === 'POST') {
    $b = body();

    if (empty($b['user_id']))   json_err('user_id 가 필요합니다.');
    if (empty($b['name']))      json_err('루틴 이름(name) 이 필요합니다.');
    if (empty($b['exercises']) || !is_array($b['exercises'])) {
        json_err('exercises 배열이 필요합니다.');
    }

    $pdo = get_pdo();
    $pdo->beginTransaction();

    try {
        // 루틴 헤더 삽입
        $stmt = $pdo->prepare(
            'INSERT INTO routines (user_id, name, ai_generated) VALUES (:uid, :name, :ai)'
        );
        $stmt->execute([
            ':uid'  => (int)$b['user_id'],
            ':name' => $b['name'],
            ':ai'   => isset($b['ai_generated']) ? (int)(bool)$b['ai_generated'] : 0,
        ]);
        $routine_id = (int)$pdo->lastInsertId();

        // 운동 목록 삽입
        $exStmt = $pdo->prepare('
            INSERT IGNORE INTO routine_exercises (routine_id, exercise_id, sets, reps, weight)
            VALUES (:rid, :eid, :sets, :reps, :weight)
        ');
        foreach ($b['exercises'] as $idx => $ex) {
            if (empty($ex['exercise_id'])) {
                throw new InvalidArgumentException("exercises[{$idx}].exercise_id 가 없습니다.");
            }
            $exStmt->execute([
                ':rid'    => $routine_id,
                ':eid'    => (int)$ex['exercise_id'],
                ':sets'   => (int)($ex['sets']   ?? 3),
                ':reps'   => (int)($ex['reps']   ?? 10),
                ':weight' => (float)($ex['weight'] ?? 0),
            ]);
        }

        $pdo->commit();
        json_ok(['routine_id' => $routine_id, 'message' => '루틴이 저장되었습니다.'], 201);

    } catch (InvalidArgumentException $e) {
        $pdo->rollBack();
        json_err($e->getMessage());
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_err('저장 중 오류가 발생했습니다: ' . $e->getMessage(), 500);
    }
}

// ──────────────────────────────────────────────
//  DELETE /api/routines.php?id=5&user_id=1
// ──────────────────────────────────────────────
if ($method === 'DELETE') {
    $id      = filter_input(INPUT_GET, 'id',      FILTER_VALIDATE_INT);
    $user_id = filter_input(INPUT_GET, 'user_id', FILTER_VALIDATE_INT);

    if (!$id || !$user_id) json_err('id 와 user_id 가 필요합니다.');

    $stmt = get_pdo()->prepare(
        'DELETE FROM routines WHERE id = :id AND user_id = :uid'
    );
    $stmt->execute([':id' => $id, ':uid' => $user_id]);

    if ($stmt->rowCount() === 0) json_err('루틴을 찾을 수 없습니다.', 404);

    json_ok(['message' => '루틴이 삭제되었습니다.']);
}

json_err('지원하지 않는 메서드입니다.', 405);
