// H의 저택 서비스 워커: 한 번 받은 파일을 저장해 두어 인터넷이 끊겨도 혼자 하기는 계속할 수 있게 한다.
// 진행 상황은 여기가 아니라 localStorage 에 저장된다.
const CACHE = "h-mansion-v2"; // v1 에 쌓인 옛 파일들은 activate 에서 지운다

/** assets/view3d-AbC12345.js → "assets/view3d-*.js" (새 버전이 나오면 같은 이름의 옛 파일을 지우려고) */
const stem = (path) => {
  const m = path.match(/^(.*\/assets\/.+)-[\w-]{8}(\.\w+)$/);
  return m ? m[1] + "-*" + m[2] : null;
};

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "./index.html", "./manifest.webmanifest", "./icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 글꼴 파일은 한 번 받으면 바뀌지 않으니 저장해 두고 쓴다 (오프라인에서도 제 글꼴로)
  if (url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }
  // 글꼴 목록(css)은 새로 받되, 안 되면 저장본
  if (url.hostname === "fonts.googleapis.com") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error()))
    );
    return;
  }
  if (url.origin !== location.origin) return; // 함께하기 연결 서버 등은 그대로
  // 페이지는 새 버전을 먼저, 안 되면 저장본
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }
  // 파일 이름에 버전이 붙은 assets 등은 저장본을 먼저
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(async (c) => {
              // 같은 파일의 예전 버전은 버린다. 안 그러면 새로 올릴 때마다 저장 공간이 계속 늘어난다
              const s = stem(url.pathname);
              if (s) {
                for (const old of await c.keys()) {
                  const p = new URL(old.url).pathname;
                  if (p !== url.pathname && stem(p) === s) await c.delete(old);
                }
              }
              await c.put(req, copy);
            });
          }
          return res;
        })
    )
  );
});
