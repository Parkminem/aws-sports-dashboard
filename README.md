# AWS 기반 스포츠 데이터 분석 대시보드

KBO 야구장 9곳의 득점 지수를 비교하는 React 대시보드를 시드니 리전의 단일 EC2에 배포했습니다. AWS 콘솔에서 VPC, 서브넷, 보안 그룹과 EC2를 구성하고, SSH로 접속해 Nginx와 FastAPI를 운영했습니다. 2026년 12월 30일에 외부 접속과 장애 복구를 검증한 뒤 데모 인스턴스를 종료했습니다.

| 실습 | 검증 결과 |
| --- | --- |
| 네트워크와 접근 제어 | 퍼블릭 서브넷에서 HTTP 접속, SSH는 단일 IPv4 `/32`로 제한, `IMDSv2 Required` 확인 |
| 배포 | 외부 브라우저에서 구장 9곳과 `/health` 응답 확인 |
| 운영 | CloudWatch에서 CPU와 네트워크 지표 조회, FastAPI 중단·복구 후 Nginx 경유 `200 → 502 → 200` 확인 |
| 비용과 정리 | 월 USD 2 예산 설정, EC2 `terminated`, 시드니의 실행 인스턴스·볼륨·스냅샷·탄력적 IP 각 0개 확인 |

[AWS 실습 사례](docs/AWS-CASE-STUDY.md) · [캡처에서 확인한 증빙](docs/EVIDENCE.md) · [배포 절차](DEPLOY.md) · [운영 절차](OPERATIONS.md)

![KBO 구장 9곳의 득점 지수를 표시한 대시보드](docs/images/dashboard-preview.png)

*FastAPI 응답 데이터와 React 프로덕션 빌드로 로컬에서 렌더링한 화면입니다.*

## AWS 배포 구성

```mermaid
flowchart LR
    browser["사용자 브라우저"]
    cloudwatch["Amazon CloudWatch"]

    subgraph vpc["시드니 리전 VPC · 10.20.0.0/16"]
        igw["인터넷 게이트웨이"]

        subgraph public["퍼블릭 서브넷 · 10.20.1.0/24"]
            subgraph ec2["EC2 t3.micro · Ubuntu 24.04"]
                nginx["Nginx · HTTP 80"]
                react["React 정적 파일"]
                api["FastAPI · 127.0.0.1:8000"]
                data["KBO 구장 기준값 JSON"]
                nginx -->|"/"| react
                nginx -->|"/api/parks · /health"| api
                api --> data
            end
        end

        private["프라이빗 서브넷 · 10.20.2.0/24 · VPC 내부 경로"]
    end

    browser -->|"HTTP 80"| igw
    igw --> nginx
    ec2 -.->|"CPU · 네트워크 지표"| cloudwatch
```

EC2 보안 그룹은 HTTP 80을 공개하고 SSH 22는 실습자의 IPv4 주소 한 개(`/32`)로 제한했습니다. FastAPI는 `systemd`로 관리했습니다. 프라이빗 서브넷은 퍼블릭 서브넷과 라우팅을 비교하는 데 사용했습니다.

## 앱 구성

- React는 `GET /api/parks` 응답을 받아 구장별 지수를 표시합니다. `App.jsx`의 `useEffect`가 요청을 보내고 `useState`가 로딩, 성공, 오류 상태를 관리합니다.
- FastAPI는 시작 시 로컬 JSON을 읽고 `GET /health`에 `{"status":"ok"}`로 응답합니다. 이 응답은 API 프로세스 상태를 확인합니다.
- 로컬에서는 Vite가 브라우저의 `/api`와 `/health` 요청을 `127.0.0.1:8000`으로 전달합니다. EC2에서는 Nginx가 같은 경로를 FastAPI로 전달합니다.

## 데이터 출처

원본의 `name_ko`와 `baseline_factors.runs_pct`를 추출해 [구장 기준값 JSON](api/data/kbo-park-baselines.json)으로 저장했습니다. 원본은 중립 대비 변화율을 사용합니다. 대시보드에서는 `100 + runs_pct`로 환산합니다. 예를 들어 `-5%`는 지수 95입니다. 이 값은 구장 효과를 반영한 고정 스냅샷이며, 원본의 경기일 일정·기상 수집은 별도 파이프라인에서 수행됩니다. [KBO Park Factors 구장 데이터](https://github.com/Parkminem/kbo-park-factors/blob/main/data/stadiums/kbo-stadiums.json) · [산출 방법](https://github.com/Parkminem/kbo-park-factors#methodology--산출-방법)

사용한 원본 파일의 Git blob SHA는 `1e2f824b9bee654f48a304c4ba968370facc4ee7`입니다.

## 맥북에서 실행

로컬 검증에는 Node.js 24와 Python 3.14를 사용했습니다. EC2에서는 Ubuntu 24.04의 Python 3.12를 사용했습니다. 프로젝트 폴더를 연 첫 번째 터미널에서 Python 가상환경에 API 의존성을 설치하고 서버를 실행합니다.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r api/requirements.txt
python -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

같은 폴더를 연 두 번째 터미널에서 React 의존성을 설치하고 개발 서버를 실행합니다.

```sh
npm ci
npm run dev
```

브라우저에서 `http://127.0.0.1:5173/`을 열어 구장 9곳이 표시되는지 확인합니다. 다른 터미널에서 아래 명령으로 Vite를 거친 헬스 체크를 확인합니다. 성공하면 HTTP 200과 `{"status":"ok"}`가 표시됩니다.

```sh
curl -i http://127.0.0.1:5173/health
```

`npm run build`는 Nginx에 배포할 `dist/` 폴더를 생성합니다.

## EC2 배포 설정

- [systemd 서비스 설정](deploy/sports-dashboard-api.service)은 Ubuntu의 `/opt/sports-dashboard`에서 `ubuntu` 사용자로 FastAPI를 실행합니다. API는 `127.0.0.1:8000`에 연결을 받습니다.
- [Nginx 사이트 설정](deploy/sports-dashboard.nginx.conf)은 `/var/www/sports-dashboard`의 빌드 파일을 HTTP 80으로 제공하고 `/api/`와 `/health`를 FastAPI로 전달합니다.
- 업로드와 두 설정의 적용 절차는 [EC2 배포 매뉴얼](DEPLOY.md)을 따릅니다.
- 배포 이후 지표·로그 확인과 FastAPI 장애·복구 절차는 [운영 매뉴얼](OPERATIONS.md)을 따릅니다.
