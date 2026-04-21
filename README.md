# IRON LOG

> Docker 기반 운동 기록 + AI 루틴 생성 웹앱

다크 테마의 운동 관리 앱입니다. 오늘의 운동을 기록하고, Ollama(llama3.2)가 목표에 맞는 맞춤 루틴을 생성해줍니다.

---

## 주요 기능

| 탭 | 기능 |
|---|---|
| 오늘의 운동 | 날짜별 종목 / 세트 / 횟수 / 무게 기록 및 삭제 |
| AI 루틴 | 목표 + 주당 운동일 입력 → llama3.2가 주간 루틴 자동 생성 |
| 통계 | 최근 30일 볼륨 차트, 총 운동일, 종목별 최고 무게 |

---

## 기술 스택

- **Frontend** — HTML / CSS / Vanilla JS (다크 테마, 포인트 컬러 `#ff4d00`)
- **Backend** — PHP 8.2 + Apache
- **Database** — MySQL 8.0
- **AI** — [Ollama](https://ollama.com/) llama3.2 (로컬 LLM)
- **인프라** — Docker / Docker Compose

---

## 아키텍처

```mermaid
flowchart TD
    Browser["브라우저\n(localhost:8080)"]

    subgraph Docker["Docker Compose Network"]
        PHP["PHP 8.2 + Apache\nworkout_php :80"]
        MySQL["MySQL 8.0\nworkout_mysql :3306"]
        Ollama["Ollama llama3.2\nworkout_ollama :11434"]
    end

    Browser -- "HTTP 요청" --> PHP
    PHP -- "PDO / SQL" --> MySQL
    PHP -- "REST API\n/api/generate" --> Ollama
    MySQL -- "운동 데이터\n루틴 / 기록" --> PHP
    Ollama -- "JSON 루틴\n응답" --> PHP
    PHP -- "JSON 응답" --> Browser
```

---

## 디렉터리 구조

```
workout-app/
├── docker-compose.yml
├── mysql/
│   └── init.sql              # DB 초기화 (테이블 5개 + 운동 25종)
└── php/
    ├── Dockerfile
    ├── apache.conf
    └── src/
        ├── index.html
        ├── assets/
        │   ├── style.css
        │   └── app.js
        └── api/
            ├── db.php         # PDO 연결 + 공통 헬퍼
            ├── exercises.php  # 운동 목록 GET
            ├── workouts.php   # 운동 기록 GET / POST / DELETE
            ├── routines.php   # 루틴 GET / POST / DELETE
            └── ollama.php     # AI 루틴 생성
```

---

## 실행 방법

### 요구사항
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / Mac / Linux)

### 실행

```bash
git clone https://github.com/<your-username>/workout-app.git
cd workout-app
docker compose up --build
```

브라우저에서 [http://localhost:8080](http://localhost:8080) 접속

> **첫 실행 시** llama3.2 모델(약 2GB)을 자동으로 다운로드합니다. 5~10분 소요될 수 있습니다.

### 종료

```bash
docker compose down
```

---

## DB 스키마

```
users
 └── id, name, goal, created_at

exercises
 └── id, name, category, muscle_group  (기본 25종 포함)

routines
 └── id, user_id, name, ai_generated, created_at

routine_exercises
 └── routine_id, exercise_id, sets, reps, weight

workout_logs
 └── id, user_id, exercise_id, date, sets, reps, weight, note
```

---

## API 엔드포인트

| Method | URL | 설명 |
|---|---|---|
| GET | `/api/exercises.php` | 운동 목록 조회 |
| GET | `/api/workouts.php?user_id=1&date=YYYY-MM-DD` | 날짜별 기록 조회 |
| POST | `/api/workouts.php` | 운동 기록 추가 |
| DELETE | `/api/workouts.php` | 운동 기록 삭제 |
| GET | `/api/routines.php?user_id=1` | 저장된 루틴 목록 |
| POST | `/api/routines.php` | 루틴 저장 |
| DELETE | `/api/routines.php?id=&user_id=` | 루틴 삭제 |
| POST | `/api/ollama.php` | AI 루틴 생성 |

---

## 라이선스

MIT
