<?php
require_once __DIR__ . '/db.php';
cors();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_err('GET 메서드만 지원합니다.', 405);
}

$category = $_GET['category'] ?? null;

if ($category) {
    $stmt = get_pdo()->prepare(
        'SELECT id, name, category, muscle_group FROM exercises WHERE category = :cat ORDER BY name'
    );
    $stmt->execute([':cat' => $category]);
} else {
    $stmt = get_pdo()->query(
        'SELECT id, name, category, muscle_group FROM exercises ORDER BY category, name'
    );
}

json_ok($stmt->fetchAll());
