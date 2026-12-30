# EC2 배포와 동작 검증

이 절차는 시드니의 `sports-dashboard-ec2`에서 Ubuntu 24.04 LTS에 배포하는 실습용입니다. SSH 접속에 사용한 공인 IPv4와 개인 키 경로를 준비합니다. SSH 세션은 열어 두고 맥북의 새 터미널에서 먼저 빌드하고 전송합니다.

요청 흐름은 `브라우저 → Nginx :80 → FastAPI 127.0.0.1:8000`입니다. Nginx는 페이지와 정적 파일을 직접 제공하고 `/api/`와 `/health`를 FastAPI로 전달합니다. `systemd`는 FastAPI의 시작과 실패 시 재시작을 관리합니다. [Ubuntu Nginx 안내](https://ubuntu.com/server/docs/how-to/web-services/install-nginx/) · [Nginx 리버스 프록시](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)

## 1. 맥북에서 빌드하고 업로드

맥북의 새 터미널에서 이 프로젝트 폴더를 엽니다. `npm run build`는 브라우저에 제공할 정적 파일을 `dist/`에 생성합니다. `tar`는 배포에 필요한 파일을 묶고 `scp`는 SSH 연결로 EC2의 `/home/ubuntu`에 전송합니다. `ec2_ip`와 키 경로는 접속에 사용한 값으로 바꿉니다.

```sh
ec2_ip='여기에_퍼블릭_IPv4'
bundle_dir=$(mktemp -d)
npm ci && npm run build && \
  COPYFILE_DISABLE=1 tar -czf "$bundle_dir/sports-dashboard.tar.gz" \
    dist api/main.py api/requirements.txt api/data/kbo-park-baselines.json \
    deploy/sports-dashboard-api.service deploy/sports-dashboard.nginx.conf && \
  scp -i "$HOME/Downloads/sports-dashboard-key.pem" \
    "$bundle_dir/sports-dashboard.tar.gz" "ubuntu@$ec2_ip:/home/ubuntu/"
```

## 2. EC2에서 FastAPI 실행

SSH 터미널에서 실행합니다. `df -h /`로 루트 디스크 용량을 확인합니다. `apt-get`은 Ubuntu의 Nginx와 Python 가상환경 패키지를 설치합니다. `install -d`는 Ubuntu 사용자가 쓸 수 있는 앱 디렉터리를 만들고, `tar -xzf`는 해당 폴더에 파일을 풉니다.

```sh
df -h /
sudo apt-get update && sudo apt-get install -y nginx python3-venv && \
  sudo install -d -o ubuntu -g ubuntu /opt/sports-dashboard && \
  tar -xzf "$HOME/sports-dashboard.tar.gz" -C /opt/sports-dashboard
```

계속해서 SSH 터미널에서 Python 의존성을 설치하고 `systemd`에 FastAPI 서비스를 등록합니다. `enable --now`는 즉시 서비스를 시작하고 부팅 시 실행을 설정합니다. 마지막 `curl`은 FastAPI의 8000번 포트를 직접 확인합니다.

```sh
cd /opt/sports-dashboard && \
  python3 -m venv .venv && \
  .venv/bin/python -m pip install --no-cache-dir -r api/requirements.txt && \
  sudo install -m 0644 deploy/sports-dashboard-api.service /etc/systemd/system/ && \
  sudo systemctl daemon-reload && \
  sudo systemctl enable --now sports-dashboard-api && \
  curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8000/health
```

`{"status":"ok"}`가 표시되면 다음으로 이동합니다. 실패하면 서비스 상태와 로그를 확인합니다.

```sh
sudo systemctl status sports-dashboard-api --no-pager
sudo journalctl -u sports-dashboard-api -n 40 --no-pager
```

## 3. EC2에서 Nginx 연결

SSH 터미널에서 빌드 파일을 웹 디렉터리에 복사하고, 활성 사이트 링크를 프로젝트 설정에 연결합니다. `nginx -t`로 문법을 검증한 뒤 설정을 적용합니다.

```sh
cd /opt/sports-dashboard && \
  sudo install -d /var/www/sports-dashboard && \
  sudo cp -a dist/. /var/www/sports-dashboard/ && \
  sudo install -m 0644 deploy/sports-dashboard.nginx.conf /etc/nginx/sites-available/sports-dashboard && \
  sudo ln -sfn /etc/nginx/sites-available/sports-dashboard /etc/nginx/sites-enabled/default && \
  sudo nginx -t && sudo systemctl reload nginx
```

재로드가 끝나면 별도로 헬스 체크를 실행합니다. 이 요청은 80번 포트에서 Nginx를 거쳐 FastAPI에 도착합니다. 첫 요청에 Nginx의 HTML 404가 표시되면 잠시 후 동일한 요청을 한 번 다시 실행합니다. [Nginx 설정 재로드](https://nginx.org/en/docs/control.html#reconfiguration)

```sh
curl -i http://127.0.0.1/health
```

## 4. 맥북에서 외부 접속 확인

1단계에서 사용한 맥북 터미널로 돌아갑니다. `curl -i`로 HTTP 상태 코드와 응답을 확인합니다. 브라우저에서 `http://공인IPv4/`를 열어 구장 9곳이 보이는 화면도 저장합니다.

```sh
curl -i "http://$ec2_ip/health"
```

성공 기준은 외부 브라우저의 구장 9곳 표시, `/health`의 `HTTP 200`과 `{"status":"ok"}`입니다.

| 증상 | 확인 지점 |
| --- | --- |
| EC2에서 `127.0.0.1:8000/health` 연결 실패 | `systemctl status sports-dashboard-api`, `journalctl -u sports-dashboard-api` |
| Nginx 응답이 `502 Bad Gateway` | FastAPI 직접 헬스 체크와 `/var/log/nginx/error.log` |
| EC2 내부에서는 정상이고 맥북에서 접속 시간 초과 | EC2의 현재 공인 IPv4, EC2에 연결된 보안 그룹의 TCP 80 인바운드, 퍼블릭 서브넷 경로 |

외부 동작을 확인한 후 [운영 매뉴얼](OPERATIONS.md)에서 지표와 로그를 조회하고 장애·복구를 실습합니다.
