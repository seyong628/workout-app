# IRON LOG - 프로젝트 현황

## 프로젝트 개요
Windows에서 Docker Desktop으로 실행하는 운동 루틴 생성기 + 기록 앱

- 앱 이름: IRON LOG
- 접속 주소: http://localhost:8080
- 실행 명령: `docker compose up --build` (workout-app 폴더에서)

## 기술 스택
- Frontend: HTML/CSS/JS (다크 테마, 포인트 컬러 #ff4d00, Bebas Neue 폰트)
- Backend: PHP 8.2 + Apache (Docker)
- DB: MySQL 8.0 (Docker)
- AI: Ollama llama3.2 (Docker)
- 차트: Chart.js 4.4.0

## 폴더 구조
```
workout-app/
├── docker-compose.yml
├── mysql/
│   └── init.sql          # DB 초기화 (테이블 5개 + 운동 25종 + 데모유저)
└── php/
    ├── Dockerfile
    ├── apache.conf
    └── src/
        ├── index.html    # 메인 UI (3탭)
        ├── assets/
        │   ├── style.css
        │   └── app.js
        └── api/
            ├── db.php        # PDO 연결, 공통 헬퍼
            ├── exercises.php # 운동 목록 GET
            ├── workouts.php  # 운동 기록 GET/POST/DELETE
            ├── routines.php  # 루틴 GET/POST
            └── ollama.php    # AI 루틴 생성
```

## DB 테이블
- users (id, name, goal, created_at)
- exercises (id, name, category, muscle_group) → 25종 기본 데이터 있음
- routines (id, user_id, name, ai_generated, created_at)
- routine_exercises (routine_id, exercise_id, sets, reps, weight)
- workout_logs (id, user_id, exercise_id, date, sets, reps, weight, note)

## 주요 기능 (3탭)
1. 오늘의 운동 탭 - 날짜 선택 → 종목/세트/무게/횟수 입력 → 기록 저장/삭제
2. AI 루틴 탭 - 목표(다이어트/근력/유지보수) + 주당 운동일(3/4/5) → llama3.2 루틴 생성 → 저장
3. 통계 탭 - 운동한 날 수, 총 볼륨, 최근 30일 차트, 종목별 최고 무게

## 완성도
- 코드: 거의 100% 완성
- 미실행 상태: Docker Desktop 설치 후 아직 `docker compose up` 안 해봄

## 알려진 버그/개선 필요 사항
1. db.php에서 DB 유저/비번이 root/root_pass로 하드코딩됨 (환경변수 무시)
2. Ollama 컨테이너 entrypoint가 llama3.2 pull 완료 후 serve 프로세스 종료될 수 있음

## 다음 할 일
1. Docker Desktop 설치 + WSL 업데이트 완료 후 `docker compose up --build` 실행
2. http://localhost:8080 접속해서 동작 확인
3. 버그 있으면 수정
4. 추가 기능 논의
