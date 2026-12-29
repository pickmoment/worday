# Worday 백업과 복원

기기 저장과 JSON 파일 저장은 외부 계정 없이 사용할 수 있습니다. 클라우드는 배포자가 아래 두 서비스 중 사용할 서비스를 등록한 뒤 활성화됩니다. 연결해도 일기가 자동으로 전송되지 않습니다.

## 배포 설정

GitHub Pages에서 클라우드 백업을 사용하려면 저장소의 **Settings → Secrets and variables → Actions → Variables**에 아래 두 공개 식별자 중 사용할 항목을 등록한 후 배포 워크플로를 다시 실행합니다. 로컬 개발에서는 다음 순서로 설정합니다.

1. 프로젝트 루트에서 `.env.example`을 `.env.local`로 복사합니다.
2. 아래에서 발급받은 공개 식별자를 입력합니다. 사용하지 않는 서비스의 값은 비워 둡니다.
3. 개발 서버를 다시 시작하거나 `npm run build`로 새로 빌드합니다. 정적 파일을 HTTPS로 배포하고, 주소가 확정되면 서비스 콘솔에 실제 출처와 콜백 URL을 등록합니다.

```dotenv
VITE_GOOGLE_CLIENT_ID=
VITE_DROPBOX_APP_KEY=
```

Vite의 `VITE_` 값은 브라우저에서 볼 수 있습니다. 클라이언트 비밀키, API 토큰, 개인 암호는 입력하지 마세요. 로컬 개발에서는 `http://localhost:5173`을 사용할 수 있습니다. 다른 포트를 쓰면 콘솔에도 같은 포트를 등록하세요.

### Google Drive

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트를 만들고 Google Drive API를 활성화합니다.
2. Google Auth Platform에서 앱 이름, 지원 연락처, 대상 사용자 등을 설정합니다. 테스트 상태에서는 테스트 계정을 추가합니다. 데이터 액세스 범위는 `https://www.googleapis.com/auth/drive.file` 하나를 요청합니다.
3. 웹 애플리케이션용 OAuth 클라이언트를 만들고 승인된 JavaScript 출처에 `https://pickmoment.github.io`처럼 **경로를 제외한 출처**를 등록합니다. 개발 환경도 사용하면 개발 출처를 별도로 추가합니다.
4. 클라이언트 ID를 `VITE_GOOGLE_CLIENT_ID`에 넣습니다. [Google Identity Services 토큰 모델](https://developers.google.com/identity/oauth2/web/guides/use-token-model)의 팝업을 사용합니다. 사용자가 Google Drive를 선택할 때만 Google 스크립트를 불러옵니다.

연결하면 [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) 범위에서 Worday 백업 목록을 조회합니다. 첫 업로드 때 필요한 경우에만 `Worday` 폴더를 만듭니다. 앱 등록을 바꾸면 과거에 만든 파일을 새 앱에서 찾지 못할 수 있습니다.

### Dropbox

1. [Dropbox App Console](https://www.dropbox.com/developers/apps)에서 Scoped access와 **App folder**를 선택해 앱을 만듭니다. 앱 폴더 제한은 콘솔에서 지정해야 합니다.
2. Permissions에서 `files.metadata.read`, `files.content.read`, `files.content.write`를 활성화하고 저장합니다.
3. Settings의 Redirect URIs에 전체 콜백 주소를 등록합니다. GitHub Pages 배포 주소는 `https://pickmoment.github.io/worday/oauth-callback.html`입니다. 기본 개발 주소는 `http://localhost:5173/worday/oauth-callback.html`입니다.
4. App key를 `VITE_DROPBOX_APP_KEY`에 넣습니다. [Authorization Code + PKCE](https://developers.dropbox.com/oauth-guide) 방식으로 단기 액세스 토큰만 발급받습니다.

정적 호스트에서 `oauth-callback.html` 요청이 SPA의 index.html로 바뀌지 않도록 합니다. 콜백의 인라인 스크립트가 실행되고 팝업이 원래 창에 응답할 수 있어야 합니다. 보안 헤더를 따로 설정한다면 팝업 연결을 유지하는 `Cross-Origin-Opener-Policy: same-origin-allow-popups`를 검토하세요. 인증 코드가 포함된 콜백 쿼리를 로그에 남기지 않도록 설정하고 콜백 응답은 `Cache-Control: no-store`로 제공합니다.

## 사용자 데이터와 보호 범위

- **파일로 저장**은 버전 1의 평문 JSON입니다. 일기, 순서와 대표 단어, 우표, 목표와 실천 연결, 현재 주간 행동, 설정을 담습니다. 입력 중인 초안, 계정 정보, 암호는 포함하지 않습니다.
- **지금 백업**은 브라우저에서 파일을 암호화하고 사용자가 선택한 서비스로 직접 전송합니다. 파일마다 새 암호를 입력하거나 같은 암호를 다시 입력할 수 있습니다. 해당 사본을 복원하려면 저장할 때 입력한 암호가 필요합니다. Worday에서는 복구할 수 없습니다.
- `worday.encrypted.v1`은 16바이트 임의 소금값과 PBKDF2-SHA-256 600,000회로 AES-256-GCM 키를 만듭니다. 12바이트 임의 IV를 사용하며 형식 이름을 추가 인증 데이터로 포함합니다. 서비스에는 암호화된 파일의 이름, 크기, 시각이 보입니다. 파일명은 UTC 시각과 UUID로 구성됩니다.
- 전송 결과로 새 파일 ID를 확인한 후에만 마지막 백업 시각, 서비스명, 변경 감지용 SHA-256 값을 이 브라우저의 로컬 저장소에 기록합니다. 이 정보는 계정별 백업 목록과 별개입니다. 토큰은 메모리에만 보관합니다. 새로고침하거나 권한이 만료되면 다시 연결합니다.
- **복원**은 로컬 파일 또는 연결한 서비스의 목록에서 시작합니다. 추가할 일기와 목표, 중복과 충돌 건수를 확인하고 교체할 항목에만 체크합니다. 다른 목표로 바뀌면서 실천 연결이 풀리는 경우 해당 날짜를 확인해야 합니다. 최종 데이터와 연결을 검사하고 IndexedDB 트랜잭션 하나로 반영합니다.
- **연결 해제**는 기기의 현재 연결만 끊습니다. 클라우드 사본은 해당 서비스에서 직접 삭제할 수 있고, 권한 철회는 각 계정의 연결된 앱 관리에서 할 수 있습니다. 서비스 변경 시 사본을 자동으로 옮기지 않습니다.

## 배포 후 점검

- `npm test -- src/features/backup`으로 형식 검사, 충돌 처리, 암호화 왕복과 잘못된 암호, 모의 API 응답 처리를 확인합니다. 자동 테스트는 실계정에 연결하지 않습니다.
- 각 서비스의 테스트 계정으로 연결 취소, 빈 목록, 최초 업로드, 두 번째 사본 추가, 목록 순서, 다른 브라우저 복원, 잘못된 암호, 중복 복원과 충돌 선택을 확인합니다.
- 만료, 오프라인, 전송 중 연결 끊김, 공간 부족 상황에서는 백업 시각과 기기 기록이 유지되는지 확인합니다. 응답 전에 연결이 끊겼다면 새로고침으로 저장 여부를 확인합니다.
- 설치형 모바일 앱에서도 OAuth 팝업과 원래 창의 연결, 다운로드 저장 위치, 서비스 워커의 인증 및 파일 API 캐시 제외를 확인합니다.
