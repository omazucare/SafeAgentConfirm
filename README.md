# SafeAgent 계정 확인 및 비밀번호 재설정

Vercel 정적 사이트. 가입 이메일 인증과 비밀번호 복구를 구분하고 URL의 오류를 성공으로 표시하지 않는다.

## 복구 흐름

1. 앱 또는 이 페이지에서 재설정 메일을 요청한다.
2. 가장 최근 메일 링크를 연다. 유효한 recovery 세션은 Supabase `/auth/v1/user`에서 먼저 검증한다.
3. 새 비밀번호를 두 번 입력하고 사용자 본인이 변경 버튼을 누른다. 인증된 `/auth/v1/user` PUT 요청이 성공했을 때만 변경 완료를 표시한다.
4. 앱으로 돌아가 새 비밀번호로 로그인한다.

만료·사용된 링크는 재발급 화면으로 안내한다. 재설정 메일 요청 성공 문구로 계정 존재 여부를 노출하지 않는다. 단순 방문 또는 인증 증거 없는 URL에서는 인증 완료를 표시하지 않는다.

토큰과 비밀번호는 localStorage·쿠키·로그에 저장하지 않는다. URL 토큰은 첫 요청 전에 지우고 메모리에서만 사용한다. 이 정적 사이트에는 공개 publishable key만 있으며 service-role 키를 넣지 않는다. 비밀번호 입력과 최종 제출은 사용자 본인이 수행한다.

## 검증

```sh
node --test recovery.test.mjs
```

테스트는 네트워크를 모킹한다. 실제 사용자의 비밀번호나 복구 링크를 생성·소비·변경하지 않는다. 실서비스에서의 변경 완료는 사용자 재시험이 필요하다.

## 배포

별도 npm 빌드 없이 이 파일들을 정적으로 배포한다. `vercel.json`은 CSP·no-referrer·no-store 헤더를 설정한다. 사이트 주소 `https://safe-agent-confirm.vercel.app/`를 Supabase Auth Site URL 또는 허용 Redirect URL로 유지한다. 운영 반영 전 변경 사항을 검토한다. 미리보기 도메인에서 메일 복구를 실제 테스트하려면 해당 도메인을 별도로 허용해야 하며, 운영 정책을 임의로 넓히지 않는다.

공식 참고: https://supabase.com/docs/guides/auth/passwords
SafeAgent User's Email Conformation Web Site
