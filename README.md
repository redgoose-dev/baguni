# 바구니(BAGUNI)

웹 프로그램 `바구니`는 이미지나 파일들을 저장하고 탐색하고 보관하기 위하여 만들어진 프로그램입니다.

스크랩하는 이미지 데이터들을 간편하게 저장하고 싶었던것이 이 프로그램을 만들게 된 계기였습니다. Goose 프로그램에서 스크랩 일도 해왔었지만 포스팅 용도로 만들어진 프로그램에서 저장하고 보관하는 일은 적합하지 않고, 새로운 공간을 만들어서 캡슐화 시키고 싶었습니다.

이 프로그램의 특징은 다음과 같습니다.

- 데이터를 독립적으로 캡슐화
- 웹서버에서 운영하기 때문에 웹 브라우저로 어디서든지 사용할 수 있습니다.
- 개인적인 공간
- 빠른 파일 업로드
- 썸네일 이미지 목록으로 데이터 탐색


## 개발·유지보수 문서

[개발 문서](docs/README.md)에서 구조와 운영 방법을 확인할 수 있습니다. 자동화 작업은 [AGENTS.md](AGENTS.md)에서 시작하세요. 운영 서버는 [Bun 1.5 AOT](docs/bun-aot.md)로 빌드합니다.

## Install

이 프로그램은 백엔드 영역부터 `node.js`가 아닌 [Bun](https://bun.sh/)을 사용하고 있습니다. 그래서 로컬 호스트에서 사용해보려면 먼저 Bun 1.5.0을 설치하세요.

새 데이터 경로에서 최초 한 번만 설치하세요. 기존 데이터가 있다면 삭제 여부를 묻는 `app:install`을 건너뜁니다.

```shell
git clone https://github.com/redgoose-dev/baguni.git
cd baguni
bun install --frozen-lockfile
bun run app:install
```


## 패스키

비밀번호로 로그인한 뒤 **계정 → 패스키 추가**에서 패스키를 등록할 수 있습니다. [사용 방법과 도메인 설정](docs/passkeys.md)을 확인하세요.

## Usage

### Development

설치후에 개발모드로 실행하려면 다음과 같이 실행합니다.

```shell
bun run dev
```

개발 중에는 Vite(`http://localhost:81`)가 화면을 제공하고 `/api`, `/file` 요청을 Bun 서버(기본 80번 포트)로 전달합니다. 포트를 바꾸려면 루트 `.env.local`에 `VITE_PORT=5173`, `PORT=4200`을 각각 한 줄씩 설정한 뒤 다시 시작하세요. 운영에서는 Bun이 화면과 API를 함께 제공합니다.

- `/client`: 프론트엔드 영역
- `/server`: 백엔드 영역

### Production

배포를 위한 빌드를 하려면 다음과 같이 실행합니다.

```shell
bun run build
```

그리고 빌드된 운영모드로 서버를 열어보려면 다음과 같이 실행합니다.

```shell
bun run preview
```


## Docker

`바구니`는 도커 이미지로 만들어져 있어서 곧바로 컨테이너를 띄울 수 있습니다.  
도커 이미지 주소는 https://hub.docker.com/r/redgoose/baguni 입니다.

현재 소스의 경량 이미지를 사용하려면 `docker build -t baguni:local .`로 빌드하고 아래 예시의 `redgoose/baguni:latest`를 `baguni:local`로 바꾸세요.

먼저 현재 디렉터리에 `data/`와 설정 파일 `.env.docker`를 준비하세요. 아래 예시는 컨테이너 내부의 기본 포트 80과 데이터 경로 `/app/data`를 사용합니다.

```shell
docker run \
  -d --name baguni \
  -p 3000:80 \
  -v ./data:/app/data \
  -v ./.env.docker:/app/.env.local \
  redgoose/baguni:latest
```

현재 소스의 경량 이미지는 서버와 설치 도구를 하나의 실행 파일로 제공합니다. **빈 볼륨으로 처음 시작할 때만** 다음 명령으로 관리자와 DB를 생성하세요.

```shell
docker exec -it baguni /app/dist/baguni install
```

기존 설치를 업데이트할 때는 데이터와 설정 마운트를 유지하세요. 예전 Bun 기반 이미지의 설치 명령은 `docker exec -it baguni bun run app:install`입니다. [AOT 운영 문서](docs/bun-aot.md)에서 차이와 검증 방법을 확인할 수 있습니다.

docker-compose.yml 파일의 모습은 다음과 같습니다.

```yaml
services:
  keep:
    container_name: baguni
    image: redgoose/baguni:latest
    volumes:
      - ./.env.docker:/app/.env.local
      - ./data:/app/data
    ports:
      - '3000:80'
```


## Support

모든것은 오픈소스이기 때문에 입맛대로 뜯어고치고 사용하셔도 됩니다.  
만약 잘 안되는것이나 궁금한 점이 있다면 [Issue](https://github.com/redgoose-dev/baguni/issues)에다 글 남겨주세요.
