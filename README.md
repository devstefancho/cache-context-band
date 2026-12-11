# cache-context-band

Claude Code 입력창 바로 위에 한 줄 띠를 그리는 mod. 데스크톱 앱용으로 그렸다(터미널에서는 링과 막대 없이 글만 나온다).

- Cache: 메인 대화가 마지막 응답을 받은 시각부터 1시간(prompt cache TTL)을 원형 링과 "N분 남음"으로 보여준다. 응답 중에는 "갱신 중", 5분 미만이면 주황, 지나면 "만료됨". TTL 이 5분인 계정이면 `hooks/register.tsx` 의 `CACHE_TTL_MS` 를 고친다.
- Context: 지금 쓰는 토큰 / 모델 window 를 막대와 %로 보여준다. 막대 색은 자동 압축 지점 대비 70% 미만 검정, 70% 이상 노랑, 90% 이상 빨강.

## 설치

Claude Code 2.1.275 이상에서:

    /plugin install cache-context-band --marketplace devstefancho/cache-context-band

## 켜고 끄기

`/cache-band` 로 끄고 켠다. 꺼 둔 상태는 다음 세션에도 이어진다.

## 시험

    claude plugin validate .
    claude plugin test .
