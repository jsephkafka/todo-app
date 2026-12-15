# Todo

Microsoft To Do를 참고해 만든 할 일 앱. **PC 설치형 앱(Electron)** 과 **모바일 웹앱(PWA)** 이 같은 코드(`web/`)를 쓰고, Supabase로 실시간 동기화됩니다.

- 모바일: https://jsephkafka.github.io/todo-app/ → 브라우저 메뉴에서 "홈 화면에 추가"
- PC: [Releases](https://github.com/jsephkafka/todo-app/releases)의 `TodoSetup-x.y.z.exe` 설치

## 기능
오늘 · 일정(오늘 고른 일 + 기한 지남·오늘·내일·이번 주·나중에, 제안) · 모두 · 완료됨 · 작업, 사용자 목록(테마 색·아이콘), 단계(하위 작업), 메모, 기한, 미리 알림(데스크탑 알림), 반복(매일/평일/매주/매월/매년), 정렬, 검색, 드래그로 순서 바꾸기·목록 이동, 우클릭/길게 눌러 메뉴, 오프라인 사용(다시 연결되면 자동 전송).
PC 앱: 트레이 상주, `Ctrl+Alt+T` 빠른 추가, Windows 시작 시 실행 옵션. 단축키 `Ctrl+N` 추가, `Ctrl+F` 검색, `Ctrl+Shift+L` 새 목록, `Esc` 닫기.

## 처음 한 번
Supabase SQL Editor에서 `supabase/todo_schema.sql` 실행. 로그인은 대시보드 계정과 같습니다.

## 개발
- `npm install` → `npm start` (PC 앱 실행), `node tools/serve.js` (웹 미리보기)
- `npm run dist` → `dist/TodoSetup-*.exe`. 경로가 길면 NSIS가 실패하니 짧은 경로에서 빌드
- 태그 `v*` 푸시 → GitHub Actions가 설치 파일을 만들어 Release에 올림
