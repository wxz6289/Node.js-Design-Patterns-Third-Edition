# Node.js Design Patterns（第三版）知识要点总结

> 本文基于本仓库 `02 ~ 13` 章的示例代码，逐章梳理核心概念、设计模式、常见陷阱与最佳实践，并对原目录中未单独成例但书中重要的内容进行了补充。
>
> 阅读建议：每一节先看「核心概念」，再对照对应示例目录的代码实现，最后回看「常见陷阱 / 最佳实践」加深理解。

---

## 第 1 章（前置）：Node.js 平台哲学（补充）

虽然仓库未单独建目录，但是后续所有模式的根基，必须先理解：

- **小核心 / 小模块（Small core, small modules）**：标准库克制，能力靠 npm 模块组合。
- **小接口（Small surface area）**：模块只暴露最少 API，倾向「单函数 / 单职责」。
- **简单实用主义（Simplicity & pragmatism）**：宁可先有一个可工作的简单实现，也不一味追求完美抽象。
- **Reactor 模式（事件循环 + 非阻塞 I/O + Demultiplexer）**：
  - 事件多路复用器（如 `epoll/kqueue/IOCP`）由 libuv 抽象为统一接口。
  - 应用线程提交 I/O 请求 → 事件循环阻塞在多路复用器上 → I/O 就绪后把对应回调放入事件队列 → 单线程依次执行回调。
  - **CPU 密集型任务会阻塞事件循环**，需要用 worker_threads / 子进程 / 拆分（见第 11 章）。
- **JavaScript 引擎层**：V8、libuv、Node bindings、Node API（`fs/net/http/...`）。

---

## 第 2 章 模块系统（CommonJS vs ESM）

对应目录：`02-the-module-system`

### 2.1 CommonJS（CJS）

- **暴露模块模式（Revealing Module Pattern）**（`01-revealing-module-pattern`）
  - 在 IIFE 内定义私有变量，只在返回对象上暴露公共 API。
  - CJS 模块系统本质就是用「函数包装 + `module.exports`」实现这一思想。
- **模块加载器原理**（`02-module-loader`）
  - 关键 API：`require`、`module`、`exports`、`__filename`、`__dirname`。
  - 加载流程：解析路径 → 读源码 → 用 `(function(exports, require, module, __filename, __dirname){ ... })` 包裹 → 执行 → 缓存到 `require.cache`。
  - **缓存键是绝对路径**，同一文件多次 `require` 返回同一实例（天然单例）。
- **循环依赖**（`03-cjs-circular-dependency`）
  - A 加载 B 时若 B 又 `require(A)`，A 会拿到 **当前为止已经导出的部分**（不是完整对象）。
  - 解决：避免循环、把循环依赖的属性放到底部赋值、或拆分共享部分。
- **导出风格**：
  - 命名导出 `04-cjs-named-exports`：`exports.foo = ...`。
  - 导出函数 `05-cjs-exporting-a-function`：直接 `module.exports = function(){...}`，常被用作「实质 - 单例 + 命名空间」。
  - 导出构造函数 `06-cjs-exporting-a-constructor`：让调用方决定实例化时机。
  - 导出实例 `07-cjs-exporting-an-instance`：实质是「模块作用域内的单例」。
  - **Monkey patching** `08-cjs-monkey-patching`：通过 `require` 修改第三方模块运行时行为；强大但破坏封装、易冲突，不推荐生产使用。

> ⚠️ **`exports` vs `module.exports`**：`exports` 只是 `module.exports` 的引用，重新赋值 `exports = {...}` 不会生效，必须 `module.exports = {...}`。

### 2.2 ECMAScript Modules（ESM）

- **语法**（`09-esm-syntax`）：`import { x } from './x.mjs'` / `export const x`。
- **默认导出**（`10-esm-default`）：`export default ...`，导入时名字可任取。
- **异步动态导入**（`11-esm-async-imports`）：`const m = await import('...')`，返回 Promise，可用于条件加载、懒加载、ESM 中加载 CJS。
- **混合导出**（`12-esm-mixed-exports`）：同时存在命名 + default 时，`import x, { y } from ...`。
- **只读 live binding**（`13-esm-read-only-live-bindings`）：
  - 导入到的不是值的拷贝，而是 **对原变量的实时只读绑定**。
  - 导入方不能修改导入的绑定（`x = 1` 报错），但导出方修改的内部变量会被立即看到。
  - 这是 ESM 与 CJS 的本质区别之一。
- **循环依赖**（`14-esm-circular-dependency`）：
  - ESM 在 **解析阶段** 静态分析图，循环时绑定先被创建再求值，因此循环依赖比 CJS 更安全（但仍可能拿到 `undefined`，访问时机要小心）。
- **修改其他模块**（`15-esm-modifying-other-modules`）：
  - 因为是只读 binding，monkey patch 必须修改 **被导出对象的属性**（如 `obj.method = ...`），而不能替换绑定本身。
- **ESM ↔ CJS 互操作**（`16-esm-cjs-interop`）：
  - ESM 可 `import cjs from 'cjs-pkg'`（拿到 `module.exports` 作为 default）。
  - CJS 想加载 ESM 必须用动态 `import()`（异步）。
  - 注意 `__dirname/__filename` 在 ESM 中没有，需要 `import.meta.url` + `fileURLToPath`。

### 2.3 补充：选择建议

- 新项目首选 ESM；与遗留生态打交道、库需要双发时使用条件导出（`exports` 字段 + `import/require` 子键）。
- 工具：`package.json` 中 `"type": "module"` 决定 `.js` 默认解析方式。

---

## 第 3 章 回调与事件

对应目录：`03-callbacks-and-events`

### 3.1 CPS（Continuation-Passing Style）

- **同步 CPS** `01-sync-cps`：回调被同步立即调用。
- **异步 CPS** `02-async-cps`：回调通过事件循环延迟调用。
- **非 CPS** `03-non-cps`：直接 `return` 风格。

### 3.2 Zalgo：行为不一致的函数

- `04-an-unpredictable-function`：同一函数在某些路径同步、其他路径异步回调，调用方难以推理 → 「释放 Zalgo」。
- 修复方式：
  - **永远异步化**回调（`05-fix-zalgo-with-sync-api`：使用同步 API 但 **强制延迟** 回调）。
  - 用 `process.nextTick` / `setImmediate` 推迟（`06-deferred-execution`）。
- 经验法则：**API 要么始终同步，要么始终异步**，绝不混合。

### 3.3 Node 回调约定

- 回调形如 `(err, result) => {}`，错误优先（error-first）。
- **错误传播**（`07-propagating-errors`）：异步函数中错误必须通过回调传，不能 `throw`，否则跨越事件边界后无法被捕获。
- **未捕获错误** `08-uncaught-errors`：监听 `process.on('uncaughtException')` 仅做日志/优雅退出，不应继续运行。

### 3.4 Observer 模式 / EventEmitter

- `09-eventemitter-find-regex`：流式发出多个结果，比一次性回调更适合「多次结果」场景。
- `10-eventemitter-extend`：通过继承 `EventEmitter` 让自定义类具备订阅能力。
- `11-eventemitter-sync-emit` 警告：构造函数内 `emit('event')` 时，订阅者还来不及 `on`，因此应在 `process.nextTick` 中发射。
- **Events vs Callbacks**：
  - `12-events-vs-callbacks`：单次结果 → 回调；多次结果 / 多个监听者 / 解耦 → 事件。
  - `13-events-plus-callbacks`：可同时支持二者（例如 `glob`），但要保持语义一致。

> 补充：EventEmitter 的 `'error'` 事件若没有监听者会直接抛出未捕获异常，必须 **始终监听 error**。

---

## 第 4 章 异步控制流（回调版）

对应目录：`04-asynchronous-control-flow-patterns-with-callbacks`

以「Web 爬虫」为贯穿案例（v1 → v4 不断进化）。

- **「回调地狱」与最佳实践**：
  - 提前 `return`，扁平化嵌套；
  - 把闭包内匿名函数提炼成命名函数（`02-web-spider-functions`）；
  - 把通用步骤抽成可复用模块。
- **顺序执行**（`03-sequential-callbacks`、`04-web-spider-v2`）：
  - 用「迭代器函数 + 递归调用 next」实现序列。
- **回调迭代模式**（`05-callback-iteration-pattern`、`06-web-spider-v3`）：
  - 通用 `iterate(index)` 函数串联任务列表。
- **并行执行**：
  - **无限并行** `07`：一次性触发所有任务，最后用「完成计数器」聚合结果。
  - **限流并行** `08`：用 `running/concurrency` 控制最大并发，处理「竞态」（同一资源被并发处理需要去重）。
- **TaskQueue 模式**（`09`、`10`、`11`）：
  - 用队列 + 工作池 + EventEmitter 暴露 `empty/error` 事件，实现可复用的并发限制器。
  - v4 爬虫即基于 TaskQueue。

> 补充：竞态防护常用「正在进行中」集合（in-flight set）+ 持久化「已完成」集合，避免重复抓取。

---

## 第 5 章 异步控制流（Promise / async-await）

对应目录：`05-...-promises-and-async-await`

### 5.1 Promise

- **Promise 基础**（`01-delay-with-promises`）：状态机 `pending → fulfilled/rejected`，一次性、不可回滚。
- **promisify**（`02-promisify`）：
  - 自己实现一遍：包裹 callback API → 返回 Promise；
  - 也可直接用 `util.promisify`。
- **Promise 化爬虫**（`03/04/05`）：
  - 顺序：链式 `then`（或 `for...of` + `await`）。
  - 无限并行：`Promise.all([...])`。
  - 限流并行：自实现 `TaskQueue` 返回 Promise，或使用 `p-limit` 这类库。

### 5.2 async / await

- **基本用法**（`06`）：`await` 解开 Promise 值；非 Promise 自动包装。
- **错误处理**（`07`）：`try/catch` 包裹；
- **return await 陷阱**（`08`）：
  - `return await p` 在普通函数中多余，但在 `try/catch` 中是 **必要** 的（否则 reject 跑出 try 外，无法被本地 catch 捕获）。
- **爬虫各版本**（`09/10/11`）。
- **Promise 递归内存泄漏**（`12-promises-recursion-leak`）：
  - 用 Promise 链做无限递归会保留越来越长的链，造成内存增长；
  - 解决：用 `async/await` 循环，或在递归点用 `setImmediate` 拆栈。

### 5.3 补充

- `Promise.allSettled` / `Promise.race` / `Promise.any` 适用场景；
- `AbortController` 在 fetch / 定时器 / Streams 中的统一取消（见第 11 章）；
- 不要混用 `new Promise(executor)` 与 `async function`，避免「双重 Promise」。

---

## 第 6 章 流（Streams）

对应目录：`06-coding-with-streams`

### 6.1 为什么用流

- `01-gzip-buffer-vs-stream`：buffer 模式必须把整个文件读入内存（≤ V8 buffer 上限 ~2GB），而 streams 边读边处理，内存恒定且时延更低。

### 6.2 流的四种类型

- Readable / Writable / Duplex / Transform。每种又有 **Object Mode** 与字节模式。

### 6.3 Readable

- **非流动模式**（`04-readable-non-flowing`）：监听 `readable` 事件 + 主动 `read()`。
- **流动模式**（`05-readable-flowing`）：监听 `data` 事件，自动消费。
- **异步迭代器**（`06-readable-async-iterator`）：`for await (const chunk of stream)`，推荐写法。
- **自定义 Readable**（`07/08`）：实现 `_read()`，或使用 `Readable.from(iterable)`。

### 6.4 Writable & 背压（Backpressure）

- `09-writable-http-entropy-server`：无脑 `write` 会导致内部 buffer 无限增长。
- `10-...-backpressure`：当 `write` 返回 `false`，必须等 `'drain'` 后再继续；这是流的核心契约。
- 自定义 Writable（`11`）：实现 `_write(chunk, enc, cb)`。

### 6.5 Transform

- `12-transform-stream-replace`：实现 `_transform` + `_flush` 完成「替换字符串」的过滤器。
- `13-transform-filter-reduce`：用 transform 流完成 map/filter/reduce 风格管线。

### 6.6 PassThrough 的妙用

- `14-...-monitoring`：插入 PassThrough 做「旁路监控」（计数、计时）。
- `15-...-late-piping`：把流先「持有」、稍后再 `pipe` 到真正的下游（如 S3 上传场景）。

### 6.7 组合

- `16-connecting-streams-using-pipes`：`a.pipe(b).pipe(c)`，但 `pipe` 不会传播错误，需要每一段都 `on('error')`。
- `17-pipeline-helper`：`stream.pipeline(a, b, c, cb)` 自动处理错误与清理，**强烈推荐**。
- 顺序/并行执行（`18 ~ 21`）：用流实现批处理，乱序并行 vs 有序并行（保留输入顺序）的实现差异。
- 高级组合：
  - `22-combined-stream`：把多段流合成一个对外的 Duplex。
  - `23-forking-streams`：一份输入分发到多个下游（如同时算 sha1 与 md5）。
  - `24-merging-streams`：多源合并为一个流。
  - `25-multiplexing`：单通道复用多逻辑流（前缀/通道 ID）。

> 补充：现代 Node 下 `crypto/zlib` 等都内置流；HTTP `req/res` 即流；`stream.pipeline` 也支持 Promise 形式 `pipeline()` from `node:stream/promises`。

---

## 第 7 章 创建型模式

对应目录：`07-creational-design-patterns`

- **Factory**：
  - `01-factory-simple`：用函数代替 `new`，更灵活、可隐藏类型。
  - `02-factory-dynamic-class`：根据参数返回不同子类型。
  - `03-factory-encapsulation`：在工厂闭包内保留私有状态。
  - `04-factory-example-profiler`：依据环境（生产 vs 开发）返回 no-op 或真实对象。
- **Builder**（`05-builder-url-builder`）：链式 setter 构造复杂对象，最后 `build()`。
- **Revealing Constructor**（`06-revealing-constructor-immutable-buffer`）：
  - 像 `new Promise(executor)` 一样把「写权限」只在构造期暴露给 executor，构造完成后对象对外只读。
- **Singleton**：
  - `07-singleton-false-uniqueness`：因为 npm 多版本可能导致「以为单例其实多实例」（不同副本各有 `module.exports`）。
  - `08-singleton-dependencies`：通过共享依赖（同一版本提升）或显式传依赖避免。
  - `09-dependency-injection`：DI 容器 / 显式注入，是更优解，便于测试与解耦。

---

## 第 8 章 结构型模式

对应目录：`08-structural-design-patterns`

- **Proxy（代理）**：
  - 实现方式：组合（`01`）、对象字面量（`02`）、对象增强 / monkey patch（`03`）、ES2015 `Proxy`（`04`）。
  - 应用：日志（`05-proxy-logging-writable-stream`）、**响应式对象**（`06-proxy-reactive`，类似 Vue 响应式核心）。
- **Decorator（装饰器）**：
  - 与 Proxy 类似，但目的是「增加新功能」而非「拦截控制」。
  - `07/08/09`：组合、对象增强、ES2015 Proxy 三种实现。
  - `10-decorator-levelup-plugin`：给 LevelDB 加「订阅写入」能力的真实例子。
- **Adapter（适配器）**（`11`）：
  - 让一个接口适配成另一个接口（例：把 LevelDB 包装成 fs API）。

> 补充：Proxy / Decorator / Adapter 的区别：
> - **Proxy**：与原对象同接口，控制访问。
> - **Decorator**：与原对象同接口，新增行为。
> - **Adapter**：暴露 **不同** 接口。

---

## 第 9 章 行为型模式

对应目录：`09-behavioral-design-patterns`

- **Strategy（策略）**（`01-strategy-multiformat-config`）：
  - Context 把可变行为委托给可替换的 Strategy（如根据扩展名选择 JSON/INI 解析）。
- **State（状态）**（`02-state-failsafe-socket`）：
  - 策略随对象内部状态自动切换；示例：socket 在「在线/离线」时切换 `send` 行为，离线时排队。
- **Template（模板方法）**（`03-template-multiformat-config`）：
  - 父类定义算法骨架，子类实现钩子方法；与 Strategy 区别在于「继承 vs 组合」。
- **Iterator / Iterable**：
  - `04-iterator-alphabet-iterator`：实现 `next()` 协议。
  - `05-iterator-iterable-matrix`：实现 `[Symbol.iterator]`。
  - `06-iterator-builtins`：内建可迭代对象（`Map/Set/...`）。
  - `07-iterator-fruit-generator`：用 Generator 简化迭代器。
  - `08-iterator-two-way`：双向迭代器。
  - `09-iterator-matrix-generator`：Generator 输出二维结构。
- **异步迭代器 / 异步生成器**：
  - `10-async-iterator-check-urls` / `11-async-generator-check-urls`：用 `for await...of` 处理异步序列。
  - `12-async-iterator-streams`：流即异步可迭代，可与 `for await` 互操作。
- **Middleware**（`13-middleware-zmq`）：
  - 「洋葱模型」管道：每个中间件既能预处理也能后处理；ZMQ 示例展示请求/响应链路。
- **Command（命令）**（`14`）：
  - 把「调用」封装为对象（含目标、方法、参数），便于排队、撤销、序列化、远程化。

> 补充：以上模式在 Express/Koa/Redux/RxJS/数据库驱动等框架中都有现实对应物。

---

## 第 10 章 通用 JavaScript（同构应用）

对应目录：`10-universal-javascript`

- **Webpack 入门**（`01-webpack-intro`）：浏览器与 Node 共享代码的打包基础。
- **代码分支**：
  - `02-runtime-code-branching`：运行时根据 `typeof window` 等判断（会把两端代码都打进包）。
  - `03-build-time-code-branching`：构建时通过 `DefinePlugin` / 别名替换，**死代码消除**，体积更小。
  - `04-module-swapping`：用 `resolve.alias` 在不同环境换不同实现。
- **React**：
  - `05-react-hello-world` / `06-react-stateful-component`：组件、状态。
  - `07-frontend-only-app`：纯前端 SPA。
  - `08-server-side-rendering`：SSR 输出首屏 HTML，提升 SEO 与首屏速度。
  - `09-asynchronous-data-retrieval`：客户端异步取数。
  - `10-universal-data-retrieval`：服务端预取数据 → 序列化注入 HTML → 客户端「水合（hydrate）」复用，避免双取。

> 补充：现代生态已普遍使用 Next.js / Remix / Nuxt 等框架内置以上模式。

---

## 第 11 章 高级技巧

对应目录：`11-advanced-recipes`

- **异步初始化**：
  - `01-async-init-quick-and-easy`：每次操作都先 `await ready`。
  - `02-async-init-queues`：未就绪时把请求排入队列，就绪后统一执行（state-less）。
  - `03-async-init-queues-state`：同上但维护连接状态机。
- **批处理与缓存**（`04-batching-and-caching`）：
  - 对相同 key 的并发请求合并为一次（in-flight cache）；
  - 完成后写入结果缓存，避免重复 I/O。
  - 这是 Dataloader / GraphQL N+1 优化的核心思想。
- **取消异步操作**：
  - `05-canceling-async-simple`：自定义 cancel 标志位。
  - `06-canceling-async-wrapper`：通用包装函数。
  - `07-canceling-async-generator`：用 generator 在 `yield` 点检查取消。
  - 现代替代：**`AbortController` / `AbortSignal`**（`fetch`、`fs.promises`、`setTimeout` 都已支持）。
- **CPU 密集任务**（`08-cpu-bound`）：
  - 不要在事件循环中跑重计算；
  - 方案：拆任务（`setImmediate` 切片）、`worker_threads`、`child_process`、外部服务。

---

## 第 12 章 可扩展性与架构模式

对应目录：`12-scalability-and-architectural-patterns`

### 12.1 扩展三立方体（Scale Cube，补充）

- **X 轴**：克隆（多进程/多实例）。
- **Y 轴**：按功能拆分（微服务）。
- **Z 轴**：按数据分片（sharding）。

### 12.2 进程级扩展

- `01-plain-http`：单进程基线。
- `02-http-cluster`：用 `cluster` 模块 fork worker，主进程负责负载均衡（round-robin）。
- `03-http-cluster-resilient`：worker 崩溃自动重启，单点故障不影响整体。
- `04-http-cluster-zero-downtime`：滚动重启，先起新 worker，再优雅关闭旧 worker，实现热升级。

### 12.3 反向代理 / 负载均衡

- `05-http-load-balancer`：前置 LB（如 Nginx/HAProxy 思想的简化实现）分发到多个后端实例。
- `06-http-dynamic-load-balancer`：基于服务发现（如 Consul/etcd 风格）动态更新后端列表。
- `07-peer-to-peer-load-balancing`：客户端侧 LB，无中心节点。

### 12.4 容器化部署

- `08-scaling-an-app-on-kubernetes`：K8s Deployment / Service / HPA 思路，平台级横向扩展。

> 补充：常见 LB 算法 — round-robin、least-connections、IP hash、加权变种；亲和性（sticky session）对带状态的连接（WebSocket）很重要。

---

## 第 13 章 消息与集成模式

对应目录：`13-messaging-and-integration-patterns`

### 13.1 消息基础（补充）

- **消息类型**：命令（command）、事件（event）、文档（document）。
- **传递语义**：at-most-once / at-least-once / exactly-once（最难）。
- **拓扑**：点对点（point-to-point）、发布订阅（pub/sub）、请求/应答（req/rep）。

### 13.2 发布/订阅

- `01-pubsub-basic-chat`：纯 WebSocket，单进程内广播。
- `02-pubsub-chat-redis`：用 Redis Pub/Sub 把广播跨进程化（典型「无状态扩展 + 中介」模式）。
- `03-pubsub-chat-zmq`：ZeroMQ 的 PUB/SUB，去中心化、低延时。
- `04-pubsub-amqp`：RabbitMQ（AMQP），强 broker、丰富路由（exchange / topic / fanout）。
- `05-pubsub-redis-streams`：Redis Streams 提供 **持久化 + 消费者组**，类 Kafka 模型。

### 13.3 任务分发（队列）

- `06-task-distribution-zmq`：ZMQ PUSH/PULL（fan-out 工作池）。
- `07-task-distribution-amqp`：AMQP 工作队列，支持 ack/重试/死信。
- `08-task-distribution-redis-streams`：Redis Streams + 消费者组实现可靠任务派发。

### 13.4 请求/响应集成

- `09-correlation-id`：在异步消息上携带相关性 ID，把响应与请求配对（解决异步上下文丢失）。
- `10-return-address`：消息中带「回信地址」，让响应可以路由回原请求方（即使在异步/异构系统中）。

> 补充：还应了解 — 幂等性、消息顺序、补偿事务（Saga）、Outbox 模式、Dead Letter Queue、消息版本演进。

---

## 跨章主题速查（补充清单）

| 主题 | 关键章节 | 推荐工具 / API |
| --- | --- | --- |
| 错误处理 | 3、4、5、6 | `try/catch`、`callback(err)`、`'error'` 事件、`stream.pipeline` |
| 取消 | 11 | `AbortController` / `AbortSignal` |
| 并发限制 | 4、5、11 | TaskQueue、`p-limit`、`p-queue` |
| 内存安全 | 5、6 | 流、避免长 Promise 链、`--max-old-space-size` |
| 可观测性 | 6、12、13 | PassThrough 监控、metrics（prom-client）、tracing（OpenTelemetry） |
| 配置策略 | 9 | Strategy / Template + `dotenv`、`config` |
| 测试 | 全章节 | `node:test`、`mocha`、`vitest`、依赖注入便于 mock |
| 类型安全（补充） | — | TypeScript / JSDoc，对模式落地很有帮助 |

---

## 学习路径建议

1. 先吃透第 2、3 章 —— 模块系统 + 异步基础。
2. 第 4、5 章对照练习把「回调爬虫」改成「Promise + async/await」版本。
3. 第 6 章动手实现一遍 `pipeline` + 自定义 Transform，体会背压。
4. 第 7、8、9 章按模式做小练习，关注「为什么 Node 这样实现」。
5. 第 11 章 batching/caching、cancel 是写库的高频技能。
6. 第 12、13 章结合 Docker / Redis / RabbitMQ 真机实操，再回看代码理解最深。

---

> 本文档为 SUMMARY 性质，建议与每个示例目录的 `README.md` + 源码对照阅读，以巩固「概念 ↔ 代码」的映射关系。
