# EC2 모니터링과 장애 복구

브라우저에서 EC2 공인 IPv4로 접속해 구장 9곳과 `/health`의 `{"status":"ok"}` 응답을 확인한 뒤 진행합니다. 이 실습에서는 EC2 한 대에서 FastAPI 서비스를 잠시 중단하고 Nginx 경유 응답과 로그를 확인한 뒤 복구합니다.

## 1. CloudWatch 기본 지표 보기

시드니(`ap-southeast-2`)의 AWS 콘솔에서 **EC2 → 인스턴스 → 실습 인스턴스 → 모니터링**을 엽니다. 최근 1시간 범위에서 `CPUUtilization`(CPU 사용률), `NetworkIn`(수신 바이트), `NetworkOut`(송신 바이트)을 확인합니다. 기본 모니터링에서 이 지표들은 5분 간격으로 제공됩니다. 시작 직후 그래프가 비어 있으면 몇 분 후 다시 조회합니다. [EC2 인스턴스 모니터링](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-cloudwatch.html) · [EC2 기본 지표](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/viewing_metrics_with_cloudwatch.html)

관찰한 지표의 이름, 값과 단위, 그래프 시각과 시간대를 기록합니다. CPU와 네트워크 그래프는 인스턴스 사용량을 보여주고 `/health`는 Nginx를 거쳐 API가 응답하는지 확인합니다.

## 2. EC2 SSH 터미널에서 정상 상태 확인

```sh
systemctl is-active nginx sports-dashboard-api
curl -i --max-time 5 http://127.0.0.1/health
sudo tail -n 8 /var/log/nginx/access.log
sudo journalctl -u sports-dashboard-api -n 12 --no-pager
```

두 서비스가 `active`이고 요청이 `200 OK`와 `{"status":"ok"}`를 반환하면 장애 실습을 진행합니다. Nginx 액세스 로그에서 해당 `/health` 요청의 응답 코드를 찾습니다.

## 3. FastAPI를 잠시 중단하고 즉시 복구

아래 두 명령 블록을 순서대로 실행합니다. 중단 후 `502`와 로그를 확인하면 바로 복구합니다. 응답이나 로그가 예상과 달라도 먼저 복구합니다.

```sh
sudo systemctl stop sports-dashboard-api
systemctl is-active sports-dashboard-api
curl -i --max-time 5 http://127.0.0.1/health
sudo tail -n 8 /var/log/nginx/error.log
```

예상 결과는 `inactive`와 `502 Bad Gateway`입니다. 오류 로그에서 `/health` 요청과 `127.0.0.1:8000` 사이의 `Connection refused`를 확인합니다. `systemctl stop`은 관리자가 요청한 중지이므로 유닛의 `Restart=on-failure`가 서비스를 다시 시작하지 않습니다. [systemd 서비스 재시작 정책](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html#Restart=)

```sh
sudo systemctl start sports-dashboard-api && \
  curl -fi --retry 5 --retry-all-errors --retry-delay 1 --max-time 5 http://127.0.0.1/health
systemctl is-active sports-dashboard-api
```

`200 OK`, `{"status":"ok"}`, `active`가 복구 기준입니다. 맥북 브라우저에서 EC2 공인 IPv4로 `http://공인IPv4/health`와 `http://공인IPv4/`를 각각 열어 응답과 구장 9곳을 확인합니다. 맥북에서 `127.0.0.1:5173`은 로컬 Vite 개발 서버 주소입니다. 복구가 실패하면 `sudo journalctl -u sports-dashboard-api -n 30 --no-pager`로 시작 오류를 확인합니다.

## 4. 실습 리소스 정리

공개 데모를 끝낼 시점에 필요한 캡처와 서버 로그를 맥북에 보관합니다. `종료(삭제)`를 하면 데모 주소와 SSH 접속이 사라지고, 종료 시 삭제가 설정된 EBS 볼륨의 데이터도 삭제됩니다. [EC2 종료 시 리소스 동작](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/how-ec2-instance-termination-works.html)

1. 시드니 콘솔에서 **EC2 → 인스턴스 → `sports-dashboard-ec2` → 인스턴스 상태 → 인스턴스 종료(삭제)**를 선택합니다. 종료 상태가 `terminated`로 바뀌는지 확인합니다. [EC2 종료 절차](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/terminating-instances.html)
2. 같은 리전의 **EC2 → 볼륨, 스냅샷, 탄력적 IP**에서 실습에 연결된 항목이 남았는지 확인합니다. 남은 실습 전용 볼륨·스냅샷은 필요한 데이터를 보관한 후 삭제하고, 별도로 할당한 실습용 탄력적 IP가 있으면 릴리스합니다. 자동 할당 공인 IPv4는 EC2 종료 시 반환됩니다. [EC2 종료 시 리소스 동작](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/how-ec2-instance-termination-works.html) · [탄력적 IP 관리](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-eips.html)
3. 실습 VPC까지 정리할 경우 **VPC → 내 VPC → `sports-dashboard-vpc` → 작업 → VPC 삭제**로 이동합니다. 확인 화면에서 대상 VPC와 삭제 목록을 확인합니다. 콘솔에서 VPC를 삭제하면 해당 VPC의 서브넷·라우팅 테이블·인터넷 게이트웨이·보안 그룹도 함께 정리됩니다. [VPC 삭제 절차](https://docs.aws.amazon.com/vpc/latest/userguide/delete-vpc.html)
4. Cost Explorer에서 실습 기간을 선택하고 청구 데이터가 갱신된 뒤 사용 비용을 기록합니다. 실습 결과에는 `terminated` 상태와 남은 볼륨·탄력적 IP 확인 결과를 남깁니다. [Cost Explorer 데이터 갱신](https://docs.aws.amazon.com/cost-management/latest/userguide/ce-what-is.html)

## 실습 증빙

이미 확보한 대시보드, 외부 `/health`, `200 → 502 → 200` 터미널, CloudWatch 캡처를 재사용합니다. 종료 전에는 `sports-dashboard-ec2`의 인스턴스 이름·유형·실행 상태·상태 검사가 보이는 화면을 한 장 추가합니다. 종료 후에는 `terminated` 상태와 실습용 볼륨·탄력적 IP의 잔존 여부를 확인한 화면을 저장합니다.

### 종료 전에 저장할 로그

EC2 SSH 터미널에서 실행하고 출력 세 개를 맥북의 텍스트 파일에 복사합니다. 아래 범위는 장애 재현과 복구가 있었던 2026-12-30 14:30~14:33 UTC입니다.

```sh
sudo grep '30/Dec/2026:14:3[0-3]:' /var/log/nginx/access.log | grep '"GET /health '
sudo grep '2026/12/30 14:3[0-3]:' /var/log/nginx/error.log | grep 'while connecting to upstream'
sudo journalctl -u sports-dashboard-api --utc --since '2026-12-30 14:30:00 UTC' --until '2026-12-30 14:34:00 UTC' --no-pager
```

Nginx 액세스 로그에는 `/health`의 응답 코드, Nginx 오류 로그에는 FastAPI upstream의 `Connection refused`, `journalctl`에는 FastAPI 서비스 중단과 시작 시각이 남습니다. 이 세 출력을 한 파일에 저장해도 됩니다.

공개 자료용 복사본에서 계정 번호, 이메일, 공인 IP, SSH 소스 IP를 가립니다. 요청 경로, 상태 코드, 시각과 오류 메시지는 남깁니다. SSH 개인 키(`.pem`)는 증빙에 포함하지 않습니다.
