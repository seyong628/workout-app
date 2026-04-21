-- ============================================================
--  workout_db 초기화 스크립트
-- ============================================================

SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

USE workout_db;

-- ============================================================
--  테이블 생성
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100)  NOT NULL,
    goal        VARCHAR(255)  NOT NULL COMMENT '운동 목표 (예: 체중 감량, 근력 증가)',
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exercises (
    id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name         VARCHAR(150) NOT NULL,
    category     ENUM('strength','cardio','flexibility','core') NOT NULL,
    muscle_group VARCHAR(100) NOT NULL COMMENT '주 자극 근육'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS routines (
    id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id      INT UNSIGNED NOT NULL,
    name         VARCHAR(150) NOT NULL,
    ai_generated TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1 = AI가 생성한 루틴',
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_routine_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS routine_exercises (
    routine_id  INT UNSIGNED NOT NULL,
    exercise_id INT UNSIGNED NOT NULL,
    sets        TINYINT UNSIGNED NOT NULL DEFAULT 3,
    reps        TINYINT UNSIGNED NOT NULL DEFAULT 10,
    weight      DECIMAL(5,2)     NOT NULL DEFAULT 0.00 COMMENT '단위: kg (0 = 맨몸)',
    PRIMARY KEY (routine_id, exercise_id),
    CONSTRAINT fk_re_routine  FOREIGN KEY (routine_id)  REFERENCES routines(id)  ON DELETE CASCADE,
    CONSTRAINT fk_re_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workout_logs (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id     INT UNSIGNED NOT NULL,
    exercise_id INT UNSIGNED NOT NULL,
    date        DATE         NOT NULL,
    sets        TINYINT UNSIGNED NOT NULL DEFAULT 1,
    reps        TINYINT UNSIGNED NOT NULL DEFAULT 10,
    weight      DECIMAL(5,2)     NOT NULL DEFAULT 0.00,
    note        VARCHAR(255)     NULL,
    created_at  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_log_user     FOREIGN KEY (user_id)     REFERENCES users(id)     ON DELETE CASCADE,
    CONSTRAINT fk_log_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
    INDEX idx_log_user_date (user_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
--  기본 운동 데이터 (25개)
-- ============================================================

INSERT INTO exercises (name, category, muscle_group) VALUES
-- ── 가슴 ────────────────────────────────────────────────────
('바벨 벤치프레스',        'strength',    '가슴, 삼두, 전면 어깨'),
('덤벨 플라이',            'strength',    '가슴, 전면 어깨'),
('인클라인 벤치프레스',    'strength',    '상부 가슴, 삼두'),
('딥스 (가슴)',            'strength',    '하부 가슴, 삼두'),
('푸시업',                 'strength',    '가슴, 삼두, 전면 어깨'),

-- ── 등 ─────────────────────────────────────────────────────
('바벨 데드리프트',        'strength',    '척추기립근, 햄스트링, 전신'),
('풀업 (턱걸이)',           'strength',    '광배근, 이두, 후면 어깨'),
('랫 풀다운',              'strength',    '광배근, 이두'),
('바벨 로우',              'strength',    '광배근, 승모근, 이두'),
('시티드 케이블 로우',     'strength',    '중부 등, 광배근'),

-- ── 어깨 ────────────────────────────────────────────────────
('오버헤드 프레스',        'strength',    '전체 어깨, 삼두'),
('덤벨 레터럴 레이즈',     'strength',    '측면 어깨'),
('페이스 풀',              'strength',    '후면 어깨, 외회전근'),

-- ── 하체 ────────────────────────────────────────────────────
('바벨 스쿼트',            'strength',    '대퇴사두, 둔근, 햄스트링'),
('레그 프레스',            'strength',    '대퇴사두, 둔근'),
('루마니안 데드리프트',    'strength',    '햄스트링, 둔근, 척추기립근'),
('런지',                   'strength',    '대퇴사두, 둔근, 햄스트링'),
('카프 레이즈',            'strength',    '비복근, 가자미근'),

-- ── 팔 ─────────────────────────────────────────────────────
('바벨 컬',                'strength',    '이두'),
('트라이셉스 푸시다운',    'strength',    '삼두'),
('해머 컬',                'strength',    '이두, 상완근'),

-- ── 코어 ────────────────────────────────────────────────────
('플랭크',                 'core',        '복횡근, 척추안정근'),
('크런치',                 'core',        '복직근'),
('레그 레이즈',            'core',        '하복부, 장요근'),

-- ── 유산소 ──────────────────────────────────────────────────
('트레드밀 러닝',          'cardio',      '심폐, 하체 전반');

-- ============================================================
--  데모 유저 1명 (선택적 — 필요 없으면 삭제 가능)
-- ============================================================

INSERT INTO users (name, goal) VALUES
('테스트 유저', '근력 증가 및 체성분 개선');
