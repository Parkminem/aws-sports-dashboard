# 실습 증빙

제공된 AWS 콘솔, 브라우저, 터미널 캡처에서 확인한 내용을 기록했다. 공개용으로 공유할 자료에는 아래 발췌를 사용한다. 원본 콘솔과 터미널 캡처에는 계정 번호, 주소 또는 리소스 식별자가 포함되어 있어 공개 폴더에 넣지 않았다.

| 캡처 | 확인한 내용 | 공개 파일명으로 사용할 수 있는 이름 |
| --- | --- | --- |
| VPC와 보안 그룹 | 퍼블릭·프라이빗 서브넷, HTTP 80과 단일 IPv4 `/32`의 SSH 22 | `network-security.png` |
| EC2 실행 상태 | `t3.micro`, `IMDSv2 Required`, 시스템·인스턴스·EBS 상태 검사 통과 | `ec2-running.png` |
| 외부 대시보드와 헬스 체크 | 구장 9곳 표시, 공인 주소의 `/health`에서 `{"status":"ok"}` 반환 | `ec2-dashboard.png`, `ec2-health.png` |
| 장애 재현과 복구 | Nginx 경유 `200 → 502 → 200`, `Connection refused (111)` | `fault-502.png`, `recovery-200.png` |
| CloudWatch | 최근 1시간의 CPU 사용률과 네트워크 입출력 그래프 | `cloudwatch.png` |
| 정리 | EC2 `종료됨(terminated)`, 시드니 실행 인스턴스·볼륨·스냅샷·탄력적 IP 각 0개 | `ec2-terminated.png`, `ec2-inventory-after.png` |

캡처를 공개할 경우 브라우저 주소창, 계정 번호와 ARN, 공인 IP, 개인 SSH 소스 IP, 이메일을 가린 사본을 사용한다. 상태, 지표값, 명령 결과는 읽을 수 있게 남긴다.

## 장애·복구 관측 기록

2026년 12월 30일, EC2 안에서 Nginx의 80번 포트로 `/health`를 요청한 결과다. 시각은 터미널 응답 헤더를 한국 표준시로 변환했다.

| 시각 (KST) | 관측 결과 |
| --- | --- |
| 23:30:34 | `200 OK`, `{"status":"ok"}` |
| 23:31:01 | FastAPI 중단 후 `502 Bad Gateway`, Nginx 로그에서 upstream 연결 거부 확인 |
| 23:32:04 | `systemctl start` 직후 요청에서 `502 Bad Gateway` |
| 23:32:05 | 첫 재시도에서 `200 OK`, `{"status":"ok"}` |
| 23:33:35 | 추가 확인에서 `200 OK`, `{"status":"ok"}` |

Nginx 오류 로그 캡처에서 실패 구간을 보여주는 필드를 발췌했다.

```text
connect() failed (111: Connection refused) while connecting to upstream
request: "GET /health HTTP/1.1"
upstream: "http://127.0.0.1:8000/health"
```

이후 외부 브라우저에서도 `/health` 정상 JSON과 대시보드의 구장 9곳을 확인했다. 서버 로그는 별도 파일로 확보하지 못해 위 기록은 캡처에 보이는 범위만 포함한다.
