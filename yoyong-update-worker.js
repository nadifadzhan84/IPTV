var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __publicField = (obj, key, value) => {
  __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
  return value;
};

// node_modules/unenv/dist/runtime/_internal/utils.mjs
function createNotImplementedError(name) {
  return new Error(`[unenv] ${name} is not implemented yet!`);
}
__name(createNotImplementedError, "createNotImplementedError");
function notImplemented(name) {
  const fn = /* @__PURE__ */ __name(() => {
    throw createNotImplementedError(name);
  }, "fn");
  return Object.assign(fn, { __unenv__: true });
}
__name(notImplemented, "notImplemented");
function notImplementedClass(name) {
  return class {
    __unenv__ = true;
    constructor() {
      throw new Error(`[unenv] ${name} is not implemented yet!`);
    }
  };
}
__name(notImplementedClass, "notImplementedClass");

// node_modules/unenv/dist/runtime/node/internal/perf_hooks/performance.mjs
var _timeOrigin = globalThis.performance?.timeOrigin ?? Date.now();
var _performanceNow = globalThis.performance?.now ? globalThis.performance.now.bind(globalThis.performance) : () => Date.now() - _timeOrigin;
var nodeTiming = {
  name: "node",
  entryType: "node",
  startTime: 0,
  duration: 0,
  nodeStart: 0,
  v8Start: 0,
  bootstrapComplete: 0,
  environment: 0,
  loopStart: 0,
  loopExit: 0,
  idleTime: 0,
  uvMetricsInfo: {
    loopCount: 0,
    events: 0,
    eventsWaiting: 0
  },
  detail: void 0,
  toJSON() {
    return this;
  }
};
var PerformanceEntry = class {
  __unenv__ = true;
  detail;
  entryType = "event";
  name;
  startTime;
  constructor(name, options) {
    this.name = name;
    this.startTime = options?.startTime || _performanceNow();
    this.detail = options?.detail;
  }
  get duration() {
    return _performanceNow() - this.startTime;
  }
  toJSON() {
    return {
      name: this.name,
      entryType: this.entryType,
      startTime: this.startTime,
      duration: this.duration,
      detail: this.detail
    };
  }
};
__name(PerformanceEntry, "PerformanceEntry");
var PerformanceMark = /* @__PURE__ */ __name(class PerformanceMark2 extends PerformanceEntry {
  entryType = "mark";
  constructor() {
    super(...arguments);
  }
  get duration() {
    return 0;
  }
}, "PerformanceMark");
var PerformanceMeasure = class extends PerformanceEntry {
  entryType = "measure";
};
__name(PerformanceMeasure, "PerformanceMeasure");
var PerformanceResourceTiming = class extends PerformanceEntry {
  entryType = "resource";
  serverTiming = [];
  connectEnd = 0;
  connectStart = 0;
  decodedBodySize = 0;
  domainLookupEnd = 0;
  domainLookupStart = 0;
  encodedBodySize = 0;
  fetchStart = 0;
  initiatorType = "";
  name = "";
  nextHopProtocol = "";
  redirectEnd = 0;
  redirectStart = 0;
  requestStart = 0;
  responseEnd = 0;
  responseStart = 0;
  secureConnectionStart = 0;
  startTime = 0;
  transferSize = 0;
  workerStart = 0;
  responseStatus = 0;
};
__name(PerformanceResourceTiming, "PerformanceResourceTiming");
var PerformanceObserverEntryList = class {
  __unenv__ = true;
  getEntries() {
    return [];
  }
  getEntriesByName(_name, _type) {
    return [];
  }
  getEntriesByType(type) {
    return [];
  }
};
__name(PerformanceObserverEntryList, "PerformanceObserverEntryList");
var Performance = class {
  __unenv__ = true;
  timeOrigin = _timeOrigin;
  eventCounts = /* @__PURE__ */ new Map();
  _entries = [];
  _resourceTimingBufferSize = 0;
  navigation = void 0;
  timing = void 0;
  timerify(_fn, _options) {
    throw createNotImplementedError("Performance.timerify");
  }
  get nodeTiming() {
    return nodeTiming;
  }
  eventLoopUtilization() {
    return {};
  }
  markResourceTiming() {
    return new PerformanceResourceTiming("");
  }
  onresourcetimingbufferfull = null;
  now() {
    if (this.timeOrigin === _timeOrigin) {
      return _performanceNow();
    }
    return Date.now() - this.timeOrigin;
  }
  clearMarks(markName) {
    this._entries = markName ? this._entries.filter((e) => e.name !== markName) : this._entries.filter((e) => e.entryType !== "mark");
  }
  clearMeasures(measureName) {
    this._entries = measureName ? this._entries.filter((e) => e.name !== measureName) : this._entries.filter((e) => e.entryType !== "measure");
  }
  clearResourceTimings() {
    this._entries = this._entries.filter((e) => e.entryType !== "resource" || e.entryType !== "navigation");
  }
  getEntries() {
    return this._entries;
  }
  getEntriesByName(name, type) {
    return this._entries.filter((e) => e.name === name && (!type || e.entryType === type));
  }
  getEntriesByType(type) {
    return this._entries.filter((e) => e.entryType === type);
  }
  mark(name, options) {
    const entry = new PerformanceMark(name, options);
    this._entries.push(entry);
    return entry;
  }
  measure(measureName, startOrMeasureOptions, endMark) {
    let start;
    let end;
    if (typeof startOrMeasureOptions === "string") {
      start = this.getEntriesByName(startOrMeasureOptions, "mark")[0]?.startTime;
      end = this.getEntriesByName(endMark, "mark")[0]?.startTime;
    } else {
      start = Number.parseFloat(startOrMeasureOptions?.start) || this.now();
      end = Number.parseFloat(startOrMeasureOptions?.end) || this.now();
    }
    const entry = new PerformanceMeasure(measureName, {
      startTime: start,
      detail: {
        start,
        end
      }
    });
    this._entries.push(entry);
    return entry;
  }
  setResourceTimingBufferSize(maxSize) {
    this._resourceTimingBufferSize = maxSize;
  }
  addEventListener(type, listener, options) {
    throw createNotImplementedError("Performance.addEventListener");
  }
  removeEventListener(type, listener, options) {
    throw createNotImplementedError("Performance.removeEventListener");
  }
  dispatchEvent(event) {
    throw createNotImplementedError("Performance.dispatchEvent");
  }
  toJSON() {
    return this;
  }
};
__name(Performance, "Performance");
var PerformanceObserver = class {
  __unenv__ = true;
  _callback = null;
  constructor(callback) {
    this._callback = callback;
  }
  takeRecords() {
    return [];
  }
  disconnect() {
    throw createNotImplementedError("PerformanceObserver.disconnect");
  }
  observe(options) {
    throw createNotImplementedError("PerformanceObserver.observe");
  }
  bind(fn) {
    return fn;
  }
  runInAsyncScope(fn, thisArg, ...args) {
    return fn.call(thisArg, ...args);
  }
  asyncId() {
    return 0;
  }
  triggerAsyncId() {
    return 0;
  }
  emitDestroy() {
    return this;
  }
};
__name(PerformanceObserver, "PerformanceObserver");
__publicField(PerformanceObserver, "supportedEntryTypes", []);
var performance = globalThis.performance && "addEventListener" in globalThis.performance ? globalThis.performance : new Performance();

// node_modules/@cloudflare/unenv-preset/dist/runtime/polyfill/performance.mjs
globalThis.performance = performance;
globalThis.Performance = Performance;
globalThis.PerformanceEntry = PerformanceEntry;
globalThis.PerformanceMark = PerformanceMark;
globalThis.PerformanceMeasure = PerformanceMeasure;
globalThis.PerformanceObserver = PerformanceObserver;
globalThis.PerformanceObserverEntryList = PerformanceObserverEntryList;
globalThis.PerformanceResourceTiming = PerformanceResourceTiming;

// node_modules/unenv/dist/runtime/node/console.mjs
import { Writable } from "node:stream";

// node_modules/unenv/dist/runtime/mock/noop.mjs
var noop_default = Object.assign(() => {
}, { __unenv__: true });

// node_modules/unenv/dist/runtime/node/console.mjs
var _console = globalThis.console;
var _ignoreErrors = true;
var _stderr = new Writable();
var _stdout = new Writable();
var log = _console?.log ?? noop_default;
var info = _console?.info ?? log;
var trace = _console?.trace ?? info;
var debug = _console?.debug ?? log;
var table = _console?.table ?? log;
var error = _console?.error ?? log;
var warn = _console?.warn ?? error;
var createTask = _console?.createTask ?? /* @__PURE__ */ notImplemented("console.createTask");
var clear = _console?.clear ?? noop_default;
var count = _console?.count ?? noop_default;
var countReset = _console?.countReset ?? noop_default;
var dir = _console?.dir ?? noop_default;
var dirxml = _console?.dirxml ?? noop_default;
var group = _console?.group ?? noop_default;
var groupEnd = _console?.groupEnd ?? noop_default;
var groupCollapsed = _console?.groupCollapsed ?? noop_default;
var profile = _console?.profile ?? noop_default;
var profileEnd = _console?.profileEnd ?? noop_default;
var time = _console?.time ?? noop_default;
var timeEnd = _console?.timeEnd ?? noop_default;
var timeLog = _console?.timeLog ?? noop_default;
var timeStamp = _console?.timeStamp ?? noop_default;
var Console = _console?.Console ?? /* @__PURE__ */ notImplementedClass("console.Console");
var _times = /* @__PURE__ */ new Map();
var _stdoutErrorHandler = noop_default;
var _stderrErrorHandler = noop_default;

// node_modules/@cloudflare/unenv-preset/dist/runtime/node/console.mjs
var workerdConsole = globalThis["console"];
var {
  assert,
  clear: clear2,
  // @ts-expect-error undocumented public API
  context,
  count: count2,
  countReset: countReset2,
  // @ts-expect-error undocumented public API
  createTask: createTask2,
  debug: debug2,
  dir: dir2,
  dirxml: dirxml2,
  error: error2,
  group: group2,
  groupCollapsed: groupCollapsed2,
  groupEnd: groupEnd2,
  info: info2,
  log: log2,
  profile: profile2,
  profileEnd: profileEnd2,
  table: table2,
  time: time2,
  timeEnd: timeEnd2,
  timeLog: timeLog2,
  timeStamp: timeStamp2,
  trace: trace2,
  warn: warn2
} = workerdConsole;
Object.assign(workerdConsole, {
  Console,
  _ignoreErrors,
  _stderr,
  _stderrErrorHandler,
  _stdout,
  _stdoutErrorHandler,
  _times
});
var console_default = workerdConsole;

// node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-console
globalThis.console = console_default;

// node_modules/unenv/dist/runtime/node/internal/process/hrtime.mjs
var hrtime = /* @__PURE__ */ Object.assign(/* @__PURE__ */ __name(function hrtime2(startTime) {
  const now = Date.now();
  const seconds = Math.trunc(now / 1e3);
  const nanos = now % 1e3 * 1e6;
  if (startTime) {
    let diffSeconds = seconds - startTime[0];
    let diffNanos = nanos - startTime[0];
    if (diffNanos < 0) {
      diffSeconds = diffSeconds - 1;
      diffNanos = 1e9 + diffNanos;
    }
    return [diffSeconds, diffNanos];
  }
  return [seconds, nanos];
}, "hrtime"), { bigint: /* @__PURE__ */ __name(function bigint() {
  return BigInt(Date.now() * 1e6);
}, "bigint") });

// node_modules/unenv/dist/runtime/node/internal/process/process.mjs
import { EventEmitter } from "node:events";

// node_modules/unenv/dist/runtime/node/internal/tty/read-stream.mjs
import { Socket } from "node:net";
var ReadStream = class extends Socket {
  fd;
  constructor(fd) {
    super();
    this.fd = fd;
  }
  isRaw = false;
  setRawMode(mode) {
    this.isRaw = mode;
    return this;
  }
  isTTY = false;
};
__name(ReadStream, "ReadStream");

// node_modules/unenv/dist/runtime/node/internal/tty/write-stream.mjs
import { Socket as Socket2 } from "node:net";
var WriteStream = class extends Socket2 {
  fd;
  constructor(fd) {
    super();
    this.fd = fd;
  }
  clearLine(dir3, callback) {
    callback && callback();
    return false;
  }
  clearScreenDown(callback) {
    callback && callback();
    return false;
  }
  cursorTo(x, y, callback) {
    callback && typeof callback === "function" && callback();
    return false;
  }
  moveCursor(dx, dy, callback) {
    callback && callback();
    return false;
  }
  getColorDepth(env2) {
    return 1;
  }
  hasColors(count3, env2) {
    return false;
  }
  getWindowSize() {
    return [this.columns, this.rows];
  }
  columns = 80;
  rows = 24;
  isTTY = false;
};
__name(WriteStream, "WriteStream");

// node_modules/unenv/dist/runtime/node/internal/process/process.mjs
var Process = class extends EventEmitter {
  env;
  hrtime;
  nextTick;
  constructor(impl) {
    super();
    this.env = impl.env;
    this.hrtime = impl.hrtime;
    this.nextTick = impl.nextTick;
    for (const prop of [...Object.getOwnPropertyNames(Process.prototype), ...Object.getOwnPropertyNames(EventEmitter.prototype)]) {
      const value = this[prop];
      if (typeof value === "function") {
        this[prop] = value.bind(this);
      }
    }
  }
  emitWarning(warning, type, code) {
    console.warn(`${code ? `[${code}] ` : ""}${type ? `${type}: ` : ""}${warning}`);
  }
  emit(...args) {
    return super.emit(...args);
  }
  listeners(eventName) {
    return super.listeners(eventName);
  }
  #stdin;
  #stdout;
  #stderr;
  get stdin() {
    return this.#stdin ??= new ReadStream(0);
  }
  get stdout() {
    return this.#stdout ??= new WriteStream(1);
  }
  get stderr() {
    return this.#stderr ??= new WriteStream(2);
  }
  #cwd = "/";
  chdir(cwd2) {
    this.#cwd = cwd2;
  }
  cwd() {
    return this.#cwd;
  }
  arch = "";
  platform = "";
  argv = [];
  argv0 = "";
  execArgv = [];
  execPath = "";
  title = "";
  pid = 200;
  ppid = 100;
  get version() {
    return "";
  }
  get versions() {
    return {};
  }
  get allowedNodeEnvironmentFlags() {
    return /* @__PURE__ */ new Set();
  }
  get sourceMapsEnabled() {
    return false;
  }
  get debugPort() {
    return 0;
  }
  get throwDeprecation() {
    return false;
  }
  get traceDeprecation() {
    return false;
  }
  get features() {
    return {};
  }
  get release() {
    return {};
  }
  get connected() {
    return false;
  }
  get config() {
    return {};
  }
  get moduleLoadList() {
    return [];
  }
  constrainedMemory() {
    return 0;
  }
  availableMemory() {
    return 0;
  }
  uptime() {
    return 0;
  }
  resourceUsage() {
    return {};
  }
  ref() {
  }
  unref() {
  }
  umask() {
    throw createNotImplementedError("process.umask");
  }
  getBuiltinModule() {
    return void 0;
  }
  getActiveResourcesInfo() {
    throw createNotImplementedError("process.getActiveResourcesInfo");
  }
  exit() {
    throw createNotImplementedError("process.exit");
  }
  reallyExit() {
    throw createNotImplementedError("process.reallyExit");
  }
  kill() {
    throw createNotImplementedError("process.kill");
  }
  abort() {
    throw createNotImplementedError("process.abort");
  }
  dlopen() {
    throw createNotImplementedError("process.dlopen");
  }
  setSourceMapsEnabled() {
    throw createNotImplementedError("process.setSourceMapsEnabled");
  }
  loadEnvFile() {
    throw createNotImplementedError("process.loadEnvFile");
  }
  disconnect() {
    throw createNotImplementedError("process.disconnect");
  }
  cpuUsage() {
    throw createNotImplementedError("process.cpuUsage");
  }
  setUncaughtExceptionCaptureCallback() {
    throw createNotImplementedError("process.setUncaughtExceptionCaptureCallback");
  }
  hasUncaughtExceptionCaptureCallback() {
    throw createNotImplementedError("process.hasUncaughtExceptionCaptureCallback");
  }
  initgroups() {
    throw createNotImplementedError("process.initgroups");
  }
  openStdin() {
    throw createNotImplementedError("process.openStdin");
  }
  assert() {
    throw createNotImplementedError("process.assert");
  }
  binding() {
    throw createNotImplementedError("process.binding");
  }
  permission = { has: /* @__PURE__ */ notImplemented("process.permission.has") };
  report = {
    directory: "",
    filename: "",
    signal: "SIGUSR2",
    compact: false,
    reportOnFatalError: false,
    reportOnSignal: false,
    reportOnUncaughtException: false,
    getReport: /* @__PURE__ */ notImplemented("process.report.getReport"),
    writeReport: /* @__PURE__ */ notImplemented("process.report.writeReport")
  };
  finalization = {
    register: /* @__PURE__ */ notImplemented("process.finalization.register"),
    unregister: /* @__PURE__ */ notImplemented("process.finalization.unregister"),
    registerBeforeExit: /* @__PURE__ */ notImplemented("process.finalization.registerBeforeExit")
  };
  memoryUsage = Object.assign(() => ({
    arrayBuffers: 0,
    rss: 0,
    external: 0,
    heapTotal: 0,
    heapUsed: 0
  }), { rss: () => 0 });
  mainModule = void 0;
  domain = void 0;
  send = void 0;
  exitCode = void 0;
  channel = void 0;
  getegid = void 0;
  geteuid = void 0;
  getgid = void 0;
  getgroups = void 0;
  getuid = void 0;
  setegid = void 0;
  seteuid = void 0;
  setgid = void 0;
  setgroups = void 0;
  setuid = void 0;
  _events = void 0;
  _eventsCount = void 0;
  _exiting = void 0;
  _maxListeners = void 0;
  _debugEnd = void 0;
  _debugProcess = void 0;
  _fatalException = void 0;
  _getActiveHandles = void 0;
  _getActiveRequests = void 0;
  _kill = void 0;
  _preload_modules = void 0;
  _rawDebug = void 0;
  _startProfilerIdleNotifier = void 0;
  _stopProfilerIdleNotifier = void 0;
  _tickCallback = void 0;
  _disconnect = void 0;
  _handleQueue = void 0;
  _pendingMessage = void 0;
  _channel = void 0;
  _send = void 0;
  _linkedBinding = void 0;
};
__name(Process, "Process");

// node_modules/@cloudflare/unenv-preset/dist/runtime/node/process.mjs
var globalProcess = globalThis["process"];
var getBuiltinModule = globalProcess.getBuiltinModule;
var { exit, platform, nextTick } = getBuiltinModule(
  "node:process"
);
var unenvProcess = new Process({
  env: globalProcess.env,
  hrtime,
  nextTick
});
var {
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  hasUncaughtExceptionCaptureCallback,
  setUncaughtExceptionCaptureCallback,
  loadEnvFile,
  sourceMapsEnabled,
  arch,
  argv,
  argv0,
  chdir,
  config,
  connected,
  constrainedMemory,
  availableMemory,
  cpuUsage,
  cwd,
  debugPort,
  dlopen,
  disconnect,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  finalization,
  features,
  getActiveResourcesInfo,
  getMaxListeners,
  hrtime: hrtime3,
  kill,
  listeners,
  listenerCount,
  memoryUsage,
  on,
  off,
  once,
  pid,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  setMaxListeners,
  setSourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  title,
  throwDeprecation,
  traceDeprecation,
  umask,
  uptime,
  version,
  versions,
  domain,
  initgroups,
  moduleLoadList,
  reallyExit,
  openStdin,
  assert: assert2,
  binding,
  send,
  exitCode,
  channel,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getuid,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setuid,
  permission,
  mainModule,
  _events,
  _eventsCount,
  _exiting,
  _maxListeners,
  _debugEnd,
  _debugProcess,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _kill,
  _preload_modules,
  _rawDebug,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  _disconnect,
  _handleQueue,
  _pendingMessage,
  _channel,
  _send,
  _linkedBinding
} = unenvProcess;
var _process = {
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  hasUncaughtExceptionCaptureCallback,
  setUncaughtExceptionCaptureCallback,
  loadEnvFile,
  sourceMapsEnabled,
  arch,
  argv,
  argv0,
  chdir,
  config,
  connected,
  constrainedMemory,
  availableMemory,
  cpuUsage,
  cwd,
  debugPort,
  dlopen,
  disconnect,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exit,
  finalization,
  features,
  getBuiltinModule,
  getActiveResourcesInfo,
  getMaxListeners,
  hrtime: hrtime3,
  kill,
  listeners,
  listenerCount,
  memoryUsage,
  nextTick,
  on,
  off,
  once,
  pid,
  platform,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  setMaxListeners,
  setSourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  title,
  throwDeprecation,
  traceDeprecation,
  umask,
  uptime,
  version,
  versions,
  // @ts-expect-error old API
  domain,
  initgroups,
  moduleLoadList,
  reallyExit,
  openStdin,
  assert: assert2,
  binding,
  send,
  exitCode,
  channel,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getuid,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setuid,
  permission,
  mainModule,
  _events,
  _eventsCount,
  _exiting,
  _maxListeners,
  _debugEnd,
  _debugProcess,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _kill,
  _preload_modules,
  _rawDebug,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  _disconnect,
  _handleQueue,
  _pendingMessage,
  _channel,
  _send,
  _linkedBinding
};
var process_default = _process;

// node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-process
globalThis.process = process_default;

// src/auth.ts
var SESSION_COOKIE_NAME = "yoyong_admin_session";
var SESSION_TTL_SECONDS = 12 * 60 * 60;
function base64UrlEncode(bytes) {
  let s = "";
  for (const b of bytes)
    s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(base64UrlEncode, "base64UrlEncode");
function base64UrlDecode(s) {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++)
    out[i] = bin.charCodeAt(i);
  return out;
}
__name(base64UrlDecode, "base64UrlDecode");
async function hmacSign(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}
__name(hmacSign, "hmacSign");
function constantTimeEqual(a, b) {
  if (a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++)
    diff |= a[i] ^ b[i];
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
async function createSessionCookie(adminToken, now = Date.now()) {
  const expiry = Math.floor(now / 1e3) + SESSION_TTL_SECONDS;
  const sig = await hmacSign(adminToken, String(expiry));
  return `${expiry}.${base64UrlEncode(sig)}`;
}
__name(createSessionCookie, "createSessionCookie");
async function verifySessionCookie(adminToken, cookieValue, now = Date.now()) {
  const dot = cookieValue.indexOf(".");
  if (dot < 0)
    return false;
  const expiryStr = cookieValue.slice(0, dot);
  const sigPart = cookieValue.slice(dot + 1);
  const expiry = Number(expiryStr);
  if (!Number.isInteger(expiry) || expiry <= 0)
    return false;
  if (expiry < Math.floor(now / 1e3))
    return false;
  let providedSig;
  try {
    providedSig = base64UrlDecode(sigPart);
  } catch {
    return false;
  }
  const expectedSig = await hmacSign(adminToken, expiryStr);
  return constantTimeEqual(providedSig, expectedSig);
}
__name(verifySessionCookie, "verifySessionCookie");
function parseCookies(header) {
  const out = {};
  if (!header)
    return out;
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq < 0)
      continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k)
      out[k] = decodeURIComponent(v);
  }
  return out;
}
__name(parseCookies, "parseCookies");
function buildSessionSetCookie(value, secure = true) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (secure)
    parts.push("Secure");
  return parts.join("; ");
}
__name(buildSessionSetCookie, "buildSessionSetCookie");
function buildClearSessionCookie(secure = true) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0"
  ];
  if (secure)
    parts.push("Secure");
  return parts.join("; ");
}
__name(buildClearSessionCookie, "buildClearSessionCookie");
async function isAdminAuthenticated(request, adminToken) {
  const auth = request.headers.get("authorization") ?? "";
  if (adminToken && auth === `Bearer ${adminToken}`)
    return true;
  const cookies = parseCookies(request.headers.get("cookie"));
  const session = cookies[SESSION_COOKIE_NAME];
  if (session)
    return verifySessionCookie(adminToken, session);
  return false;
}
__name(isAdminAuthenticated, "isAdminAuthenticated");

// src/admin.ts
var KV_KEY_PLAYLIST = "playlist:m3u";
var KV_KEY_PLAYLIST_META = "playlist:meta";
var KV_KEY_VERSION = "version:current";
var CSS = `
@import url("https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;800&family=Share+Tech+Mono&display=swap");
:root {
  color-scheme: dark;
  --bg: #04070c;
  --bg-soft: #07111a;
  --panel: rgba(8, 20, 30, 0.78);
  --panel-strong: rgba(10, 24, 36, 0.92);
  --line: rgba(80, 255, 160, 0.22);
  --text: #d8fff1;
  --muted: #8ec7b1;
  --green: #63ff8d;
  --green-strong: #14ff72;
  --cyan: #38e7ff;
  --orange: #ffbd2e;
  --pink: #ff57bd;
  --purple: #b978ff;
  --danger: #ff6e6e;
  --shadow-green: 0 0 18px rgba(20, 255, 114, 0.28);
  --shadow-cyan: 0 0 18px rgba(56, 231, 255, 0.25);
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100vh;
  overflow-x: hidden;
  position: relative;
  isolation: isolate;
  font-family: "Share Tech Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  line-height: 1.55;
  color: var(--text);
  background:
    radial-gradient(circle at top left, rgba(20, 255, 114, 0.16), transparent 34%),
    radial-gradient(circle at top right, rgba(56, 231, 255, 0.12), transparent 28%),
    radial-gradient(circle at bottom center, rgba(255, 87, 189, 0.1), transparent 34%),
    linear-gradient(180deg, #02050a 0%, #061019 44%, #03070d 100%);
}
body::before,
body::after {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
}
body::before {
  background:
    linear-gradient(rgba(26, 255, 138, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(26, 255, 138, 0.06) 1px, transparent 1px);
  background-size: 100% 40px, 40px 100%;
  opacity: 0.28;
}
body::after {
  background: repeating-linear-gradient(
    to bottom,
    rgba(180, 255, 222, 0.06) 0,
    rgba(180, 255, 222, 0.06) 1px,
    transparent 1px,
    transparent 4px
  );
  opacity: 0.18;
  mix-blend-mode: screen;
}
a {
  color: var(--cyan);
  text-decoration: none;
}
a:hover { color: #91f4ff; }
::selection {
  background: rgba(56, 231, 255, 0.28);
  color: #f5fffc;
}
.shell {
  width: min(1240px, calc(100% - 2rem));
  margin: 0 auto;
  padding: 1.3rem 0 3rem;
  position: relative;
  z-index: 1;
}
.hero,
.panel {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(99, 255, 141, 0.22);
  background: linear-gradient(180deg, rgba(11, 24, 35, 0.82), rgba(4, 12, 20, 0.9));
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.02), 0 24px 60px rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(12px);
}
.hero::after,
.panel::after {
  content: "";
  position: absolute;
  inset: auto -18% -52% auto;
  width: 240px;
  height: 240px;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(20, 255, 114, 0.18), transparent 70%);
  pointer-events: none;
}
.hero > *,
.panel > * {
  position: relative;
  z-index: 1;
}
.hero {
  border-radius: 16px;
  padding: 1.4rem 1.4rem 1.6rem;
}
.panel {
  border-radius: 14px;
  padding: 1.25rem;
}
.auth-shell {
  display: grid;
  place-items: center;
  min-height: 100vh;
}
.auth-hero {
  width: min(1100px, 100%);
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
  gap: 1.2rem;
  align-items: stretch;
}
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}
.logout-form { display: inline-flex; }
.eyebrow,
.panel-kicker {
  margin: 0 0 0.55rem;
  color: var(--green);
  opacity: 0.95;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  font-size: 0.74rem;
}
.hero-title,
h2,
h3 {
  margin: 0;
  font-family: "Orbitron", "Segoe UI", sans-serif;
  letter-spacing: 0.05em;
}
.hero-title {
  font-size: clamp(2rem, 5vw, 4.3rem);
  line-height: 0.97;
  color: #b9ffca;
  text-transform: uppercase;
  text-shadow:
    0 0 8px rgba(99, 255, 141, 0.5),
    0 0 26px rgba(99, 255, 141, 0.3),
    0 0 48px rgba(56, 231, 255, 0.14);
}
.lead {
  max-width: 66ch;
  margin: 0.85rem 0 0;
  font-size: 1.08rem;
  color: #ccffee;
}
.muted {
  color: var(--muted);
  font-size: 0.95rem;
}
.chip-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
  gap: 0.7rem;
  margin-top: 1.2rem;
}
.chip,
.badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  padding: 0.75rem 0.95rem;
  min-height: 52px;
  border-radius: 10px;
  border: 1px solid currentColor;
  background: rgba(255, 255, 255, 0.03);
  font-family: "Orbitron", "Segoe UI", sans-serif;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.chip {
  width: 100%;
}
.badge {
  min-width: 118px;
  min-height: 46px;
  padding: 0.58rem 0.9rem;
  border-radius: 10px;
  font-size: 0.68rem;
}
.tone-green { color: var(--green); box-shadow: inset 0 0 18px rgba(20, 255, 114, 0.08), var(--shadow-green); }
.tone-cyan { color: var(--cyan); box-shadow: inset 0 0 18px rgba(56, 231, 255, 0.08), var(--shadow-cyan); }
.tone-orange { color: var(--orange); box-shadow: inset 0 0 18px rgba(255, 189, 46, 0.08), 0 0 18px rgba(255, 189, 46, 0.2); }
.tone-pink { color: var(--pink); box-shadow: inset 0 0 18px rgba(255, 87, 189, 0.08), 0 0 18px rgba(255, 87, 189, 0.18); }
.tone-purple { color: var(--purple); box-shadow: inset 0 0 18px rgba(185, 120, 255, 0.08), 0 0 18px rgba(185, 120, 255, 0.18); }
.tone-danger { color: var(--danger); box-shadow: inset 0 0 18px rgba(255, 110, 110, 0.08), 0 0 18px rgba(255, 110, 110, 0.18); }
.stats-grid,
.grid-2,
.feature-grid,
.helper-grid,
.api-grid {
  display: grid;
  gap: 1rem;
}
.stats-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-top: 1.45rem;
}
.grid-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 1rem;
}
.feature-grid,
.helper-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.api-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.stat-card,
.mini-card,
.api-item {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(5, 14, 22, 0.72);
  padding: 1.1rem;
}
.stat-card {
  min-height: 196px;
  display: grid;
  align-content: start;
  gap: 0.45rem;
}
.mini-card {
  min-height: 228px;
}
.api-item {
  min-height: 164px;
}
.stat-label {
  color: #8fe7b3;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  font-size: 0.74rem;
}
.stat-value {
  font-family: "Orbitron", "Segoe UI", sans-serif;
  font-size: clamp(1.6rem, 3vw, 2.45rem);
  line-height: 1;
  color: #f3fff7;
  text-shadow: 0 0 20px rgba(99, 255, 141, 0.16);
}
.stat-note {
  margin: 0;
  color: var(--muted);
  font-size: 0.94rem;
}
.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1rem;
}
.panel-head.slim { margin-bottom: 0.8rem; }
h2 {
  font-size: 1.15rem;
  color: #d8fff1;
  text-transform: uppercase;
}
h3 {
  font-size: 1rem;
  color: #e7fff4;
  text-transform: uppercase;
}
.row {
  display: grid;
  grid-template-columns: minmax(108px, 160px) minmax(0, 1fr);
  gap: 0.6rem 1rem;
  align-items: start;
}
.row dt {
  color: #86d8ab;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.8rem;
}
.row dd {
  margin: 0;
  word-break: break-word;
  white-space: pre-wrap;
  color: #f4fffa;
}
form { display: grid; gap: 0.95rem; }
label {
  display: grid;
  gap: 0.38rem;
  color: #dafff3;
  font-weight: 600;
}
input,
textarea {
  width: 100%;
  font: inherit;
  color: var(--text);
  padding: 0.88rem 0.92rem;
  border-radius: 10px;
  border: 1px solid rgba(83, 255, 145, 0.18);
  background: rgba(4, 13, 22, 0.78);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.02);
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}
input::placeholder,
textarea::placeholder { color: rgba(190, 241, 216, 0.48); }
input:focus,
textarea:focus {
  outline: none;
  border-color: rgba(56, 231, 255, 0.72);
  box-shadow: 0 0 0 3px rgba(56, 231, 255, 0.16), 0 0 28px rgba(56, 231, 255, 0.1);
  transform: translateY(-1px);
}
textarea {
  min-height: 7rem;
  resize: vertical;
}
input[type=file] {
  padding: 0.85rem;
  background: rgba(4, 13, 22, 0.92);
}
input[type=file]::file-selector-button {
  margin-right: 0.9rem;
  min-width: 156px;
  min-height: 64px;
  padding: 0.75rem 0.95rem;
  border: 1px solid rgba(99, 255, 141, 0.32);
  border-radius: 10px;
  background: rgba(20, 255, 114, 0.14);
  color: #d8fff1;
  font: inherit;
  cursor: pointer;
}
button {
  appearance: none;
  border: 1px solid rgba(20, 255, 114, 0.38);
  border-radius: 10px;
  padding: 0.95rem 1.18rem;
  min-height: 64px;
  font: inherit;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #031008;
  background: linear-gradient(135deg, var(--green-strong), #99ff7b);
  box-shadow: 0 0 28px rgba(20, 255, 114, 0.2);
  cursor: pointer;
  transition: transform 0.18s ease, filter 0.18s ease, box-shadow 0.18s ease;
}
button:hover {
  transform: translateY(-2px);
  filter: brightness(1.04);
  box-shadow: 0 0 34px rgba(20, 255, 114, 0.24);
}
button.secondary {
  color: var(--text);
  background: linear-gradient(135deg, rgba(56, 231, 255, 0.14), rgba(185, 120, 255, 0.14));
  border-color: rgba(56, 231, 255, 0.28);
  box-shadow: 0 0 24px rgba(56, 231, 255, 0.1);
}
form > button {
  justify-self: start;
  width: min(100%, 320px);
}
.logout-form button {
  width: auto;
  min-width: 148px;
  min-height: 56px;
  padding-inline: 1.2rem;
}
.flash {
  margin-top: 1rem;
  padding: 0.95rem 1rem;
  border-radius: 10px;
  border: 1px solid transparent;
}
.flash.ok {
  color: #dffff0;
  background: rgba(20, 255, 114, 0.09);
  border-color: rgba(20, 255, 114, 0.34);
  box-shadow: inset 0 0 18px rgba(20, 255, 114, 0.08);
}
.flash.err {
  color: #ffe7e7;
  background: rgba(255, 110, 110, 0.1);
  border-color: rgba(255, 110, 110, 0.34);
  box-shadow: inset 0 0 18px rgba(255, 110, 110, 0.06);
}
.history {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 0.75rem;
}
.history-scroll {
  max-height: 26rem;
  overflow: auto;
  padding-right: 0.25rem;
}
.history li {
  padding: 0.9rem 1rem;
  border-radius: 10px;
  border: 1px solid rgba(56, 231, 255, 0.14);
  background: rgba(7, 18, 28, 0.76);
}
.history strong {
  display: block;
  margin-bottom: 0.32rem;
  color: #f4fffa;
  font-family: "Orbitron", "Segoe UI", sans-serif;
  font-size: 0.94rem;
}
.history p {
  margin: 0.42rem 0 0;
  color: var(--muted);
}
.mini-card p,
.footnote,
.api-item p {
  margin: 0.5rem 0 0;
  color: var(--muted);
}
.api-item {
  text-decoration: none;
  display: block;
  min-height: 164px;
}
.api-label {
  display: block;
  margin-bottom: 0.5rem;
  color: #dcfff0;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-size: 0.78rem;
}
code {
  display: inline-block;
  padding: 0.16rem 0.42rem;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  color: #d6fff6;
  word-break: break-all;
}
.auth-panel {
  display: grid;
  align-content: start;
  min-height: 100%;
}
.auth-copy {
  display: grid;
  align-content: start;
}
.stack {
  display: grid;
  gap: 1rem;
}
@media (max-width: 1080px) {
  .stats-grid,
  .feature-grid,
  .helper-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .auth-hero,
  .grid-2,
  .api-grid {
    grid-template-columns: 1fr;
  }
  .chip-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .shell { width: min(100% - 1rem, 100%); }
  .hero,
  .panel { border-radius: 12px; }
  .hero { padding: 1.1rem; }
  .panel { padding: 1rem; }
  .topbar {
    flex-direction: column;
    align-items: stretch;
  }
  .stats-grid,
  .feature-grid,
  .helper-grid {
    grid-template-columns: 1fr;
  }
  .chip-row {
    grid-template-columns: 1fr;
  }
  .row {
    grid-template-columns: 1fr;
    gap: 0.3rem;
  }
  .hero-title { font-size: clamp(1.7rem, 10vw, 2.7rem); }
  form > button {
    width: 100%;
  }
}
`;
function htmlEscape(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(htmlEscape, "htmlEscape");
function htmlPage(title2, body) {
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#04070c">
<title>${htmlEscape(title2)}</title>
<style>${CSS}</style>
</head>
<body>${body}</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer"
    }
  });
}
__name(htmlPage, "htmlPage");
function redirect(location, extraHeaders = {}) {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store", ...extraHeaders }
  });
}
__name(redirect, "redirect");
function loginPage(error3, redirectTo = "/admin") {
  const body = `
<main class="shell auth-shell">
  <section class="hero auth-hero">
    <div class="auth-copy stack">
      <div>
        <p class="eyebrow">_ yoyong-admin / secure gateway</p>
        <h1 class="hero-title">Yoyong Control Node</h1>
        <p class="lead">Panel admin untuk upload playlist M3U dan release APK dengan tampilan cyber-neon modern seperti dashboard digital futuristik.</p>
      </div>
      <div class="chip-row">
        <span class="chip tone-green">Secure Session</span>
        <span class="chip tone-cyan">KV + R2 Sync</span>
        <span class="chip tone-orange">Playlist Pipeline</span>
        <span class="chip tone-pink">APK Release</span>
      </div>
      <div class="feature-grid">
        <article class="mini-card tone-green">
          <h3>Fast Update</h3>
          <p>Seed playlist dan kirim APK baru dari satu panel yang langsung terhubung ke Worker.</p>
        </article>
        <article class="mini-card tone-cyan">
          <h3>Live Control</h3>
          <p>Metadata versi aktif, riwayat R2, dan endpoint aplikasi tampil dalam satu layar.</p>
        </article>
        <article class="mini-card tone-purple">
          <h3>Protected Access</h3>
          <p>Login memakai ADMIN_TOKEN dan sesi cookie HttpOnly agar akses admin tetap rapat.</p>
        </article>
      </div>
    </div>
    <div class="panel auth-panel">
      <div class="panel-head slim">
        <div>
          <p class="panel-kicker">_ auth/login</p>
          <h2>Masuk Admin</h2>
        </div>
        <span class="badge tone-pink">Protected</span>
      </div>
      <p class="muted">Masukkan <code>ADMIN_TOKEN</code> untuk membuka dashboard update.</p>
      ${error3 ? `<div class="flash err">${htmlEscape(error3)}</div>` : ""}
      <form method="post" action="/admin/login" autocomplete="off">
        <input type="hidden" name="next" value="${htmlEscape(redirectTo)}">
        <label>
          Password (ADMIN_TOKEN)
          <input type="password" name="password" placeholder="Masukkan ADMIN_TOKEN" autofocus required>
        </label>
        <button type="submit">Buka Dashboard</button>
      </form>
      <p class="footnote">Sesi login bersifat sementara dan otomatis memakai cookie HttpOnly dengan masa aktif terbatas.</p>
    </div>
  </section>
</main>
`;
  return htmlPage("Yoyong Admin \xB7 Login", body);
}
__name(loginPage, "loginPage");
async function readVersion(env2) {
  const stored = await env2.YOYONG_KV.get(KV_KEY_VERSION, "json");
  if (stored)
    return stored;
  const versionCode = Number(env2.DEFAULT_VERSION_CODE || "1");
  return {
    versionCode,
    versionName: env2.DEFAULT_VERSION_NAME || `${versionCode}.0.0`,
    apkKey: env2.DEFAULT_APK_KEY || `apks/yoyong-v${versionCode}.apk`,
    url: "/api/download",
    changelog: "",
    releasedAt: (/* @__PURE__ */ new Date(0)).toISOString()
  };
}
__name(readVersion, "readVersion");
async function readPlaylistMeta(env2) {
  const meta = await env2.YOYONG_KV.get(
    KV_KEY_PLAYLIST_META,
    "json"
  );
  if (!meta)
    return null;
  const playlist = await env2.YOYONG_KV.get(KV_KEY_PLAYLIST);
  if (!playlist)
    return null;
  const channels = (playlist.match(/^#EXTINF:/gm) || []).length;
  return { ...meta, channels, sizeBytes: new TextEncoder().encode(playlist).byteLength };
}
__name(readPlaylistMeta, "readPlaylistMeta");
function fmtBytes(n) {
  if (n < 1024)
    return `${n} B`;
  if (n < 1024 * 1024)
    return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
__name(fmtBytes, "fmtBytes");
function fmtDate(iso) {
  if (!iso || iso.startsWith("1970-"))
    return "\u2014";
  return new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}
__name(fmtDate, "fmtDate");
async function dashboardPage(env2, flash) {
  const [version2, playlistMeta, list] = await Promise.all([
    readVersion(env2),
    readPlaylistMeta(env2),
    env2.YOYONG_R2.list({ prefix: "apks/", limit: 100 })
  ]);
  const apkObjects = list.objects.slice().sort((a, b) => b.uploaded.getTime() - a.uploaded.getTime());
  const versionName = htmlEscape(version2.versionName || `${version2.versionCode}.0.0`);
  const versionCode = htmlEscape(String(version2.versionCode));
  const versionSize = version2.sizeBytes ? fmtBytes(version2.sizeBytes) : "-";
  const versionSha = htmlEscape(version2.sha256 || "-");
  const versionChangelog = htmlEscape(version2.changelog || "-");
  const playlistState = playlistMeta ? "Synced" : "Waiting";
  const playlistTone = playlistMeta ? "tone-cyan" : "tone-orange";
  const playlistChannels = playlistMeta ? playlistMeta.channels : 0;
  const playlistUpdated = playlistMeta ? fmtDate(playlistMeta.updatedAt) : "Belum ada upload";
  const playlistSize = playlistMeta ? fmtBytes(playlistMeta.sizeBytes) : "-";
  const latestArchive = apkObjects[0];
  const latestArchiveVersion = latestArchive?.customMetadata?.versionName ? `v${htmlEscape(latestArchive.customMetadata.versionName)}` : "Belum ada";
  const latestArchiveTime = latestArchive ? fmtDate(latestArchive.uploaded.toISOString()) : "Belum ada APK";
  const historyHtml = apkObjects.length === 0 ? `<p class="muted">Belum ada APK di R2.</p>` : `<ul class="history">${apkObjects.map(
    (o) => `<li>
      <strong>${o.customMetadata?.versionName ? `v${htmlEscape(o.customMetadata.versionName)}` : htmlEscape(o.key)}</strong>
      <div><code>${htmlEscape(o.key)}</code></div>
      <p>${fmtBytes(o.size)} - ${fmtDate(o.uploaded.toISOString())}</p>
    </li>`
  ).join("")}</ul>`;
  const body = `
<main class="shell">
  <section class="hero">
    <div class="topbar">
      <div>
        <p class="eyebrow">_ yoyong-admin / release console</p>
        <h1 class="hero-title">Yoyong Update Matrix</h1>
        <p class="lead">Dashboard neon digital untuk upload playlist, publish APK, dan memantau endpoint aplikasi dari satu panel admin.</p>
      </div>
      <form method="post" action="/admin/logout" class="logout-form">
        <button type="submit" class="secondary">Logout</button>
      </form>
    </div>
    <div class="chip-row">
      <span class="chip tone-green">Playlist M3U</span>
      <span class="chip tone-cyan">R2 Storage</span>
      <span class="chip tone-orange">Release APK</span>
      <span class="chip tone-pink">Session Guard</span>
      <span class="chip tone-purple">Worker API</span>
    </div>
    <div class="stats-grid">
      <article class="stat-card tone-green">
        <span class="stat-label">Active APK</span>
        <strong class="stat-value">v${versionName}</strong>
        <p class="stat-note">Code ${versionCode} - ${versionSize}</p>
      </article>
      <article class="stat-card tone-cyan">
        <span class="stat-label">Channels</span>
        <strong class="stat-value">${playlistChannels}</strong>
        <p class="stat-note">Playlist ${playlistState.toLowerCase()} - ${playlistSize}</p>
      </article>
      <article class="stat-card tone-orange">
        <span class="stat-label">R2 Archive</span>
        <strong class="stat-value">${apkObjects.length}</strong>
        <p class="stat-note">APK tersimpan - latest ${latestArchiveVersion}</p>
      </article>
      <article class="stat-card tone-pink">
        <span class="stat-label">Control State</span>
        <strong class="stat-value">${playlistMeta ? "ONLINE" : "IDLE"}</strong>
        <p class="stat-note">Playlist update ${playlistUpdated}</p>
      </article>
    </div>
  </section>

  ${flash ? `<div class="flash ${flash.type}">${htmlEscape(flash.msg)}</div>` : ""}

  <section class="grid-2">
    <article class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">_ active/release</p>
          <h2>Versi Aktif</h2>
        </div>
        <span class="badge tone-green">Live</span>
      </div>
      <dl class="row">
        <dt>versionCode</dt><dd><code>${versionCode}</code></dd>
        <dt>versionName</dt><dd>${versionName}</dd>
        <dt>changelog</dt><dd>${versionChangelog}</dd>
        <dt>released</dt><dd>${fmtDate(version2.releasedAt)}</dd>
        <dt>size</dt><dd>${versionSize}</dd>
        <dt>sha256</dt><dd><code>${versionSha}</code></dd>
        <dt>download URL</dt><dd><a href="/api/download" target="_blank" rel="noreferrer"><code>/api/download</code></a></dd>
      </dl>
    </article>

    <article class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">_ playlist/status</p>
          <h2>Playlist M3U</h2>
        </div>
        <span class="badge ${playlistTone}">${playlistState}</span>
      </div>
      ${playlistMeta ? `<dl class="row">
        <dt>hash</dt><dd><code>${htmlEscape(playlistMeta.hash)}</code></dd>
        <dt>updated</dt><dd>${playlistUpdated}</dd>
        <dt>channels</dt><dd>${playlistChannels}</dd>
        <dt>size</dt><dd>${playlistSize}</dd>
        <dt>URL aplikasi</dt><dd><a href="/api/playlist.m3u" target="_blank" rel="noreferrer"><code>/api/playlist.m3u</code></a></dd>
      </dl>` : `<p class="muted">Playlist belum di-seed. Upload file <code>.m3u</code> untuk mengaktifkan endpoint channel aplikasi.</p>`}
      <form method="post" action="/admin/upload-playlist" enctype="multipart/form-data">
        <label>
          File playlist (.m3u)
          <input type="file" name="file" accept=".m3u,audio/x-mpegurl,text/plain" required>
        </label>
        <button type="submit">Upload Playlist</button>
      </form>
    </article>
  </section>

  <section class="grid-2">
    <article class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">_ apk/deploy</p>
          <h2>Release APK Baru</h2>
        </div>
        <span class="badge tone-orange">Deploy</span>
      </div>
      <form method="post" action="/admin/upload-apk" enctype="multipart/form-data">
        <label>
          File APK (.apk, maks ~95 MB)
          <input type="file" name="file" accept=".apk,application/vnd.android.package-archive" required>
        </label>
        <label>
          versionCode (integer, naik tiap rilis)
          <input type="number" name="versionCode" min="1" step="1" required>
        </label>
        <label>
          versionName (mis. 5.0.0)
          <input type="text" name="versionName" placeholder="5.0.0" required>
        </label>
        <label>
          Changelog (tampil di dialog update aplikasi)
          <textarea name="changelog" rows="3" placeholder="Tambah channel, perbaikan bug, optimasi performa..."></textarea>
        </label>
        <button type="submit">Release APK</button>
      </form>
      <p class="footnote">APK disimpan ke R2, lalu metadata versi aktif di KV akan diganti ke rilis terbaru.</p>
    </article>

    <article class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">_ r2/history</p>
          <h2>History Versi APK</h2>
        </div>
        <span class="badge tone-purple">${apkObjects.length} Arsip</span>
      </div>
      <p class="muted">Upload terakhir: ${latestArchiveTime}</p>
      <div class="history-scroll">
        ${historyHtml}
      </div>
    </article>
  </section>

  <section class="grid-2">
    <article class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">_ flow/guide</p>
          <h2>Quick Guide</h2>
        </div>
        <span class="badge tone-cyan">Flow</span>
      </div>
      <div class="helper-grid">
        <article class="mini-card tone-green">
          <h3>1. Seed Playlist</h3>
          <p>Upload file M3U terbaru agar endpoint aplikasi langsung menarik channel baru.</p>
        </article>
        <article class="mini-card tone-orange">
          <h3>2. Publish APK</h3>
          <p>Naikkan <code>versionCode</code>, isi <code>versionName</code>, lalu release file APK ke R2.</p>
        </article>
        <article class="mini-card tone-pink">
          <h3>3. Verify Endpoint</h3>
          <p>Cek <code>/api/download</code> dan <code>/api/playlist.m3u</code> setelah deploy selesai.</p>
        </article>
      </div>
    </article>

    <article class="panel">
      <div class="panel-head">
        <div>
          <p class="panel-kicker">_ worker/api</p>
          <h2>API Contract</h2>
        </div>
        <span class="badge tone-green">CI Ready</span>
      </div>
      <div class="api-grid">
        <a class="api-item tone-cyan" href="/api/download" target="_blank" rel="noreferrer">
          <span class="api-label">Download aktif</span>
          <code>/api/download</code>
          <p>Unduh APK versi aktif yang sedang dipakai aplikasi.</p>
        </a>
        <a class="api-item tone-green" href="/api/playlist.m3u" target="_blank" rel="noreferrer">
          <span class="api-label">Playlist aktif</span>
          <code>/api/playlist.m3u</code>
          <p>Preview endpoint playlist hasil upload terakhir.</p>
        </a>
        <div class="api-item tone-orange">
          <span class="api-label">POST release</span>
          <code>/api/admin/release</code>
          <p>Kirim APK via script CI dengan header otorisasi admin.</p>
        </div>
        <div class="api-item tone-pink">
          <span class="api-label">POST playlist</span>
          <code>/api/admin/playlist</code>
          <p>Update playlist dari curl atau pipeline otomatis.</p>
        </div>
        <div class="api-item tone-purple">
          <span class="api-label">GET list</span>
          <code>/api/admin/list</code>
          <p>Ambil daftar objek rilis untuk audit dan integrasi tooling.</p>
        </div>
        <div class="api-item tone-green">
          <span class="api-label">Auth header</span>
          <code>Authorization: Bearer ADMIN_TOKEN</code>
          <p>Tetap gunakan bearer token untuk workflow otomatis di luar UI.</p>
        </div>
      </div>
    </article>
  </section>
</main>
`;
  return htmlPage("Yoyong Admin \xB7 Dashboard", body);
}
__name(dashboardPage, "dashboardPage");
function isUploadedFile(v) {
  return typeof v === "object" && v !== null && typeof v.arrayBuffer === "function";
}
__name(isUploadedFile, "isUploadedFile");
async function sha256Hex(buf) {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
async function handleAdmin(request, env2, path) {
  const method = request.method.toUpperCase();
  if (path === "/admin/login") {
    if (method === "GET")
      return loginPage();
    if (method === "POST")
      return handleLoginPost(request, env2);
  }
  if (path === "/admin/logout" && method === "POST") {
    return redirect("/admin/login", { "set-cookie": buildClearSessionCookie() });
  }
  const authed = await isAdminAuthenticated(request, env2.ADMIN_TOKEN);
  if (!authed)
    return redirect(`/admin/login?next=${encodeURIComponent(path)}`);
  if (path === "/admin" && method === "GET")
    return dashboardPage(env2);
  if (path === "/admin/upload-playlist" && method === "POST")
    return handleUploadPlaylist(request, env2);
  if (path === "/admin/upload-apk" && method === "POST")
    return handleUploadApk(request, env2);
  return new Response("not found", { status: 404 });
}
__name(handleAdmin, "handleAdmin");
async function handleLoginPost(request, env2) {
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/admin");
  if (!password || password !== env2.ADMIN_TOKEN) {
    return loginPage("Password salah.", next);
  }
  const cookie = await createSessionCookie(env2.ADMIN_TOKEN);
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
  return redirect(safeNext, { "set-cookie": buildSessionSetCookie(cookie) });
}
__name(handleLoginPost, "handleLoginPost");
async function handleUploadPlaylist(request, env2) {
  let form;
  try {
    form = await request.formData();
  } catch (e) {
    return dashboardPage(env2, { type: "err", msg: `Gagal parse form: ${e.message}` });
  }
  const file = form.get("file");
  if (!isUploadedFile(file)) {
    return dashboardPage(env2, { type: "err", msg: "File playlist tidak ditemukan." });
  }
  const buf = await file.arrayBuffer();
  if (buf.byteLength === 0) {
    return dashboardPage(env2, { type: "err", msg: "File playlist kosong." });
  }
  const text2 = new TextDecoder().decode(buf);
  if (!text2.trimStart().startsWith("#EXTM3U")) {
    return dashboardPage(env2, {
      type: "err",
      msg: "File harus diawali #EXTM3U (format M3U valid)."
    });
  }
  const hash = (await sha256Hex(buf)).slice(0, 16);
  const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  await Promise.all([
    env2.YOYONG_KV.put(KV_KEY_PLAYLIST, text2),
    env2.YOYONG_KV.put(KV_KEY_PLAYLIST_META, JSON.stringify({ hash, updatedAt }))
  ]);
  return dashboardPage(env2, {
    type: "ok",
    msg: `Playlist berhasil di-update. hash=${hash}, ${buf.byteLength} bytes.`
  });
}
__name(handleUploadPlaylist, "handleUploadPlaylist");
async function handleUploadApk(request, env2) {
  let form;
  try {
    form = await request.formData();
  } catch (e) {
    return dashboardPage(env2, { type: "err", msg: `Gagal parse form: ${e.message}` });
  }
  const file = form.get("file");
  const versionCodeRaw = String(form.get("versionCode") ?? "");
  const versionName = String(form.get("versionName") ?? "").trim();
  const changelog = String(form.get("changelog") ?? "").trim();
  if (!isUploadedFile(file)) {
    return dashboardPage(env2, { type: "err", msg: "File APK tidak ditemukan." });
  }
  const versionCode = Number(versionCodeRaw);
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    return dashboardPage(env2, { type: "err", msg: "versionCode harus integer > 0." });
  }
  if (!versionName) {
    return dashboardPage(env2, { type: "err", msg: "versionName wajib diisi." });
  }
  const buf = await file.arrayBuffer();
  if (buf.byteLength === 0) {
    return dashboardPage(env2, { type: "err", msg: "File APK kosong." });
  }
  if (buf.byteLength > 95 * 1024 * 1024) {
    return dashboardPage(env2, {
      type: "err",
      msg: "APK > 95 MB. Pakai script release-apk.mjs untuk upload langsung ke R2."
    });
  }
  const apkKey = `apks/yoyong-v${versionCode}.apk`;
  const sha256 = await sha256Hex(buf);
  await env2.YOYONG_R2.put(apkKey, buf, {
    httpMetadata: {
      contentType: "application/vnd.android.package-archive",
      contentDisposition: `attachment; filename="Yoyong-Masamba-TV_v${versionCode}.apk"`
    },
    customMetadata: { versionCode: String(versionCode), versionName, sha256 }
  });
  const info3 = {
    versionCode,
    versionName,
    apkKey,
    url: `/api/download?v=${versionCode}`,
    changelog,
    sha256,
    sizeBytes: buf.byteLength,
    releasedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  await env2.YOYONG_KV.put(KV_KEY_VERSION, JSON.stringify(info3));
  return dashboardPage(env2, {
    type: "ok",
    msg: `APK v${versionName} (versionCode ${versionCode}) di-release. ${fmtBytes(buf.byteLength)}, sha256 ${sha256.slice(0, 12)}\u2026`
  });
}
__name(handleUploadApk, "handleUploadApk");

// src/index.ts
var KV_KEY_PLAYLIST2 = "playlist:m3u";
var KV_KEY_PLAYLIST_META2 = "playlist:meta";
var KV_KEY_VERSION2 = "version:current";
var src_default = {
  async fetch(request, env2, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    try {
      if (method === "GET" && path === "/healthz")
        return text("ok");
      if (method === "GET" && path === "/api/version")
        return handleGetVersion(env2);
      if (method === "GET" && path === "/api/playlist.m3u")
        return handleGetPlaylist(env2);
      if (method === "GET" && path === "/api/playlist-version")
        return handleGetPlaylistVersion(env2);
      if (method === "GET" && path === "/api/download")
        return handleDownload(request, env2, url);
      if (path === "/admin" || path.startsWith("/admin/")) {
        return handleAdmin(request, env2, path);
      }
      if (path.startsWith("/api/admin/")) {
        const authed = await isAdminAuthenticated(request, env2.ADMIN_TOKEN);
        if (!authed) {
          return json({ error: "unauthorized" }, 401, {
            "www-authenticate": 'Bearer realm="yoyong-admin"'
          });
        }
        if (method === "POST" && path === "/api/admin/playlist") {
          return handleAdminUpdatePlaylist(request, env2, ctx);
        }
        if (method === "POST" && path === "/api/admin/release") {
          return handleAdminRelease(request, env2);
        }
        if (method === "GET" && path === "/api/admin/list") {
          return handleAdminList(env2);
        }
      }
      if (method === "GET" && path === "/") {
        return new Response(null, { status: 302, headers: { location: "/admin" } });
      }
      return json({ error: "not_found", path }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("worker error", message);
      return json({ error: "internal_error", message }, 500);
    }
  }
};
function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      ...extraHeaders
    }
  });
}
__name(json, "json");
function text(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "access-control-allow-origin": "*",
      ...extraHeaders
    }
  });
}
__name(text, "text");
async function sha256Hex2(buf) {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex2, "sha256Hex");
async function readVersion2(env2) {
  const stored = await env2.YOYONG_KV.get(KV_KEY_VERSION2, "json");
  if (stored)
    return stored;
  const versionCode = Number(env2.DEFAULT_VERSION_CODE || "1");
  return {
    versionCode,
    versionName: env2.DEFAULT_VERSION_NAME || `${versionCode}.0.0`,
    apkKey: env2.DEFAULT_APK_KEY || `apks/yoyong-v${versionCode}.apk`,
    url: "/api/download",
    changelog: "",
    releasedAt: (/* @__PURE__ */ new Date(0)).toISOString()
  };
}
__name(readVersion2, "readVersion");
async function handleGetVersion(env2) {
  const v = await readVersion2(env2);
  return json(v, 200, {
    "cache-control": "public, max-age=30"
  });
}
__name(handleGetVersion, "handleGetVersion");
async function handleGetPlaylist(env2) {
  const playlist = await env2.YOYONG_KV.get(KV_KEY_PLAYLIST2);
  if (!playlist) {
    return text("#EXTM3U\n# playlist belum di-seed. POST /api/admin/playlist untuk mengisi.\n", 200, {
      "cache-control": "no-store"
    });
  }
  const meta = await env2.YOYONG_KV.get(
    KV_KEY_PLAYLIST_META2,
    "json"
  );
  const ttl = Number(env2.PLAYLIST_CACHE_TTL || "60");
  return new Response(playlist, {
    status: 200,
    headers: {
      "content-type": "audio/x-mpegurl; charset=utf-8",
      "cache-control": `public, max-age=${ttl}`,
      "access-control-allow-origin": "*",
      ...meta?.hash ? { etag: `"${meta.hash}"` } : {},
      ...meta?.updatedAt ? { "last-modified": new Date(meta.updatedAt).toUTCString() } : {}
    }
  });
}
__name(handleGetPlaylist, "handleGetPlaylist");
async function handleGetPlaylistVersion(env2) {
  const meta = await env2.YOYONG_KV.get(
    KV_KEY_PLAYLIST_META2,
    "json"
  );
  if (!meta)
    return json({ hash: null, updatedAt: null }, 200, { "cache-control": "no-store" });
  return json(meta, 200, { "cache-control": "public, max-age=30" });
}
__name(handleGetPlaylistVersion, "handleGetPlaylistVersion");
async function handleDownload(request, env2, url) {
  const versionParam = url.searchParams.get("v");
  let apkKey;
  let filename;
  if (versionParam) {
    apkKey = `apks/yoyong-v${versionParam}.apk`;
    filename = `Yoyong-Masamba-TV_v${versionParam}.apk`;
  } else {
    const current = await readVersion2(env2);
    apkKey = current.apkKey;
    filename = `Yoyong-Masamba-TV_v${current.versionCode}.apk`;
  }
  const rangeHeader = request.headers.get("range");
  const range = rangeHeader ? parseRange(rangeHeader) : void 0;
  const obj = await env2.YOYONG_R2.get(apkKey, range ? { range } : void 0);
  if (!obj)
    return json({ error: "apk_not_found", key: apkKey }, 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("content-type", "application/vnd.android.package-archive");
  headers.set("content-disposition", `attachment; filename="${filename}"`);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "public, max-age=300");
  headers.set("access-control-allow-origin", "*");
  if (obj.httpEtag)
    headers.set("etag", obj.httpEtag);
  if (range && "offset" in range) {
    const totalSize = obj.size;
    const start = range.offset ?? 0;
    const length = range.length ?? totalSize - start;
    const end = start + length - 1;
    headers.set("content-range", `bytes ${start}-${end}/${totalSize}`);
    headers.set("content-length", String(length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { status: 200, headers });
}
__name(handleDownload, "handleDownload");
function parseRange(rangeHeader) {
  const m = /^bytes=(\d+)-(\d+)?$/.exec(rangeHeader.trim());
  if (!m)
    return void 0;
  const start = Number(m[1]);
  if (!m[2])
    return { offset: start };
  const end = Number(m[2]);
  return { offset: start, length: end - start + 1 };
}
__name(parseRange, "parseRange");
async function handleAdminUpdatePlaylist(request, env2, _ctx) {
  const body = await request.arrayBuffer();
  if (body.byteLength === 0)
    return json({ error: "empty_body" }, 400);
  if (body.byteLength > 20 * 1024 * 1024) {
    return json({ error: "playlist_too_large", maxBytes: 20 * 1024 * 1024 }, 413);
  }
  const playlistText = new TextDecoder().decode(body);
  if (!playlistText.trimStart().startsWith("#EXTM3U")) {
    return json({ error: "invalid_m3u", hint: "harus diawali dengan #EXTM3U" }, 400);
  }
  const hash = (await sha256Hex2(body)).slice(0, 16);
  const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  await Promise.all([
    env2.YOYONG_KV.put(KV_KEY_PLAYLIST2, playlistText),
    env2.YOYONG_KV.put(KV_KEY_PLAYLIST_META2, JSON.stringify({ hash, updatedAt }))
  ]);
  return json({ ok: true, hash, updatedAt, sizeBytes: body.byteLength });
}
__name(handleAdminUpdatePlaylist, "handleAdminUpdatePlaylist");
async function handleAdminRelease(request, env2) {
  const versionCodeRaw = request.headers.get("x-version-code");
  const versionName = request.headers.get("x-version-name") ?? "";
  const changelog = request.headers.get("x-changelog") ?? "";
  if (!versionCodeRaw)
    return json({ error: "missing_x_version_code" }, 400);
  const versionCode = Number(versionCodeRaw);
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    return json({ error: "invalid_version_code" }, 400);
  }
  if (!versionName)
    return json({ error: "missing_x_version_name" }, 400);
  const body = await request.arrayBuffer();
  if (body.byteLength === 0)
    return json({ error: "empty_apk" }, 400);
  if (body.byteLength > 95 * 1024 * 1024) {
    return json(
      { error: "apk_too_large_for_worker", hint: "Upload langsung ke R2 via wrangler r2 object put" },
      413
    );
  }
  const apkKey = `apks/yoyong-v${versionCode}.apk`;
  const sha256 = await sha256Hex2(body);
  await env2.YOYONG_R2.put(apkKey, body, {
    httpMetadata: {
      contentType: "application/vnd.android.package-archive",
      contentDisposition: `attachment; filename="Yoyong-Masamba-TV_v${versionCode}.apk"`
    },
    customMetadata: {
      versionCode: String(versionCode),
      versionName,
      sha256
    }
  });
  const info3 = {
    versionCode,
    versionName,
    apkKey,
    url: `/api/download?v=${versionCode}`,
    changelog,
    sha256,
    sizeBytes: body.byteLength,
    releasedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  await env2.YOYONG_KV.put(KV_KEY_VERSION2, JSON.stringify(info3));
  return json({ ok: true, version: info3 });
}
__name(handleAdminRelease, "handleAdminRelease");
async function handleAdminList(env2) {
  const [versionInfo, listed] = await Promise.all([
    readVersion2(env2),
    env2.YOYONG_R2.list({ prefix: "apks/" })
  ]);
  return json({
    current: versionInfo,
    objects: listed.objects.map((o) => ({
      key: o.key,
      size: o.size,
      uploaded: o.uploaded,
      versionCode: o.customMetadata?.versionCode,
      versionName: o.customMetadata?.versionName,
      sha256: o.customMetadata?.sha256
    }))
  });
}
__name(handleAdminList, "handleAdminList");
export {
  src_default as default
};
//# sourceMappingURL=index.js.map
