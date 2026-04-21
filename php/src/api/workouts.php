<?php
require_once __DIR__ . '/db.php';
cors();

$method = $_SERVER['REQUEST_METHOD'];

// ──────────────────────────────────────────────
//  GET /api/workouts.php?user_id=1[&date=YYYY-MM-DD]
//  날짜별(또는 전체) 운동 기록 조회
// ──────────────────────────────────────────────
if ($method === 'GET') {
    $user_id = filter_input(INPUT_GET, 'user_id', FILTER_VALIDATE_INT);
    if (!$user_id) json_err('user_id 파라미터가 필요합니다.');

    $date = $_GET['date'] ?? null;

    if ($date) {
        // 특정 날짜 기록
        $sql = '
            SELECT wl.id, wl.date, wl.sets, wl.reps, wl.weight, wl.note,
                   e.name AS exercise_name, e.category, e.muscle_group
            FROM   workout_logs wl
            JOIN   exercises e ON e.id = wl.exercise_id
            WHERE  wl.user_id = :uid AND wl.date = :date
            ORDER  BY wl.id ASC
        ';
        $stmt = get_pdo()->prepare($sql);
        $stmt->execute([':uid' => $user_id, ':date' => $date]);
    } else {
        // 전체 기록 (최신 순, 최대 100건)
        $sql = '
            SELECT wl.id, wl.date, wl.sets, wl.reps, wl.weight, wl.note,
                   e.name AS exercise_name, e.category, e.muscle_group
            FROM   workout_logs wl
            JOIN   exercises e ON e.id = wl.exercise_id
            WHERE  wl.user_id = :uid
            ORDER  BY wl.date DESC, wl.id DESC
            LIMIT  100
        ';
        $stmt = get_pdo()->prepare($sql);
        $stmt->execute([':uid' => $user_id]);
    }

    json_ok($stmt->fetchAll());
}

// ──────────────────────────────────────────────
//  POST /api/workouts.php
//  운동 기록 저장
//  Body: { user_id, exercise_id, date, sets, reps, weight, note? }
// ──────────────────────────────────────────────
if ($method === 'POST') {
    $b = body();

    $required = ['user_id', 'exercise_id', 'date', 'sets', 'reps', 'weight'];
    foreach ($required as $field) {
        if (!isset($b[$field]) || $b[$field] === '') {
            json_err("필수 필드 누락: {$field}");
        }
    }

    // date 형식 검증
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $b['date'])) {
        json_err('date 형식은 YYYY-MM-DD 이어야 합니다.');
    }

    $sql = '
        INSERT INTO workout_logs (user_id, exercise_id, date, sets, reps, weight, note)
        VALUES (:uid, :eid, :date, :sets, :reps, :weight, :note)
    ';
    $stmt = get_pdo()->prepare($sql);
    $stmt->execute([
        ':uid'    => (int)$b['user_id'],
        ':eid'    => (int)$b['exercise_id'],
        ':date'   => $b['date'],
        ':sets'   => (int)$b['sets'],
        ':reps'   => (int)$b['reps'],
        ':weight' => (float)$b['weight'],
        ':note'   => $b['note'] ?? null,
    ]);

    json_ok(['id' => (int)get_pdo()->lastInsertId(), 'message' => '기록이 저장되었습니다.'], 201);
}

// ──────────────────────────────────────────────
//  DELETE /api/workouts.php
//  Body: { id, user_id }  (user_id로 소유권 검증)
// ──────────────────────────────────────────────
if ($method === 'DELETE') {
    $b = body();

    if (empty($b['id']) || empty($b['user_id'])) {
        json_err('id 와 user_id 가 필요합니다.');
    }

    $stmt = get_pdo()->prepare(
        'DELETE FROM workout_logs WHERE id = :id AND user_id = :uid'
    );
    $stmt->execute([':id' => (int)$b['id'], ':uid' => (int)$b['user_id']]);

    if ($stmt->rowCount() === 0) {
        json_err('해당 기록을 찾을 수 없거나 삭제 권한이 없습니다.', 404);
    }

    json_ok(['message' => '기록이 삭제되었습니다.']);
}

json_err('지원하지 않는 메서드입니다.', 405);
