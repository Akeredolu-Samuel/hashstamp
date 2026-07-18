(() => {
  "use strict";

  const CFG = window.HASHSTAMP_CONFIG;
  const ABI = [
    "function stamp(bytes32 fileHash, string label) returns (uint256)",
    "function totalStamps() view returns (uint256)",
    "function getStamp(uint256 id) view returns (bytes32 fileHash, string label, address stamper, uint64 stampedAt)",
    "function countByHash(bytes32 fileHash) view returns (uint256)",
    "function idsByHash(bytes32 fileHash) view returns (uint256[])",
    "function idsByStamper(address who) view returns (uint256[])",
    "function firstStamp(bytes32 fileHash) view returns (bool found, uint256 id, address stamper, uint64 stampedAt, string label)",
  ];

  const $ = (id) => document.getElementById(id);
  const isHttp = location.protocol === "http:" || location.protocol === "https:";

  let eth = null;
  let provider = null;
  let signer = null;
  let address = null;
  let currentHash = null;
  let chainIdNum = null;

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function shortAddr(a) {
    return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
  }

  function formatTime(ts) {
    const n = Number(ts);
    if (!n) return "—";
    return new Date(n * 1000).toLocaleString();
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setStatus(html, kind) {
    const el = $("stamp-status");
    el.className = "status" + (kind ? ` ${kind}` : "");
    el.innerHTML = html || "";
  }

  function errMsg(e) {
    if (!e) return "Something went wrong";
    if (e.code === 4001 || e.code === "ACTION_REJECTED") return "Rejected in wallet";
    if (typeof e === "string") return e;
    return e.shortMessage || e.reason || e.message || "Request failed";
  }

  function parseChainId(value) {
    if (value == null) return null;
    if (typeof value === "bigint") return Number(value);
    if (typeof value === "number") return value;
    const s = String(value);
    if (s.startsWith("0x") || s.startsWith("0X")) return parseInt(s, 16);
    return parseInt(s, 10);
  }

  function isMonad() {
    return chainIdNum === CFG.chainId;
  }

  function updateUI() {
    const btn = $("btn-connect");
    const pill = $("net-pill");
    if (!address) {
      btn.textContent = "Connect wallet";
      pill.textContent = "Not connected";
      pill.classList.remove("on");
      return;
    }
    btn.textContent = shortAddr(address);
    if (isMonad()) {
      pill.textContent = "Monad Testnet";
      pill.classList.add("on");
    } else if (chainIdNum != null) {
      pill.textContent = `Chain ${chainIdNum}`;
      pill.classList.remove("on");
    } else {
      pill.textContent = "Connected";
      pill.classList.remove("on");
    }
  }

  function updateStampButton() {
    $("btn-stamp").disabled = !currentHash;
  }

  async function sha256File(file) {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    const bytes = new Uint8Array(digest);
    let hex = "0x";
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  }

  function normalizeHash(input) {
    if (!input) return null;
    let h = String(input).trim().toLowerCase();
    if (h.startsWith("0x")) h = h.slice(2);
    if (!/^[0-9a-f]{64}$/.test(h)) return null;
    return "0x" + h;
  }

  /** Prefer MetaMask, else Rabby, else first injected EVM wallet */
  function getInjected() {
    const w = window;
    if (!w.ethereum && !w.rabby) return null;

    if (w.ethereum?.providers?.length) {
      const list = w.ethereum.providers;
      return (
        list.find((p) => p.isMetaMask && !p.isRabby && !p.isBraveWallet) ||
        list.find((p) => p.isRabby) ||
        list.find((p) => p.isMetaMask) ||
        list[0]
      );
    }
    if (w.ethereum) return w.ethereum;
    if (w.rabby) return w.rabby;
    return null;
  }

  function bindEvents() {
    if (!eth?.on) return;
    eth.removeListener?.("accountsChanged", onAccountsChanged);
    eth.removeListener?.("chainChanged", onChainChanged);
    eth.on("accountsChanged", onAccountsChanged);
    eth.on("chainChanged", onChainChanged);
  }

  async function onAccountsChanged(accs) {
    if (!accs?.length) {
      address = null;
      signer = null;
      updateUI();
      $("my-stamps").innerHTML = `<p class="empty">Connect wallet to load stamps.</p>`;
      return;
    }
    address = accs[0];
    try {
      await refreshSession();
    } catch {
      updateUI();
    }
    loadMyStamps();
  }

  function onChainChanged() {
    refreshSession()
      .then(() => loadMyStamps())
      .catch(async () => {
        try {
          chainIdNum = parseChainId(await eth.request({ method: "eth_chainId" }));
          updateUI();
        } catch {
          /* ignore */
        }
      });
  }

  async function refreshSession() {
    if (!eth) return false;
    provider = new ethers.BrowserProvider(eth, "any");
    const accounts = await eth.request({ method: "eth_accounts" });
    if (!accounts?.length) {
      address = null;
      signer = null;
      try {
        chainIdNum = parseChainId(await eth.request({ method: "eth_chainId" }));
      } catch {
        chainIdNum = null;
      }
      updateUI();
      return false;
    }
    address = accounts[0];
    try {
      signer = await provider.getSigner();
      address = await signer.getAddress();
    } catch {
      signer = null;
    }
    try {
      chainIdNum = parseChainId(await eth.request({ method: "eth_chainId" }));
    } catch {
      chainIdNum = null;
    }
    updateUI();
    return true;
  }

  /** Direct connect — wallet extension popup (MetaMask / Rabby / etc.) */
  async function connect() {
    if (!isHttp) {
      $("file-banner").classList.remove("hidden");
      toast("Run START.bat and open http://localhost:8765");
      return false;
    }

    eth = getInjected();
    if (!eth) {
      toast("No wallet found. Unlock MetaMask or Rabby and refresh.");
      return false;
    }

    bindEvents();

    try {
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      if (!accounts?.length) {
        toast("No account returned");
        return false;
      }

      provider = new ethers.BrowserProvider(eth, "any");
      address = accounts[0];
      try {
        signer = await provider.getSigner();
        address = await signer.getAddress();
      } catch (e) {
        console.warn(e);
      }

      try {
        chainIdNum = parseChainId(await eth.request({ method: "eth_chainId" }));
      } catch {
        chainIdNum = null;
      }

      updateUI();
      toast("Wallet connected");
      trySwitchMonad(false).catch(() => {});
      loadMyStamps();
      return true;
    } catch (e) {
      console.error(e);
      toast(errMsg(e));
      return false;
    }
  }

  async function trySwitchMonad(rethrow) {
    if (!eth) {
      if (rethrow) throw new Error("Connect first");
      return false;
    }
    try {
      const current = parseChainId(await eth.request({ method: "eth_chainId" }));
      if (current === CFG.chainId) {
        chainIdNum = CFG.chainId;
        updateUI();
        return true;
      }
      try {
        await eth.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: CFG.chainIdHex }],
        });
      } catch (switchErr) {
        const code = switchErr?.code ?? switchErr?.data?.originalError?.code;
        if (code === 4001) {
          if (rethrow) throw switchErr;
          return false;
        }
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: CFG.chainIdHex,
              chainName: CFG.chainName,
              nativeCurrency: {
                name: CFG.currency.name,
                symbol: CFG.currency.symbol,
                decimals: CFG.currency.decimals,
              },
              rpcUrls: [CFG.rpcUrl],
              blockExplorerUrls: [CFG.explorerBase],
            },
          ],
        });
      }
      chainIdNum = parseChainId(await eth.request({ method: "eth_chainId" }));
      provider = new ethers.BrowserProvider(eth, "any");
      if (address) {
        try {
          signer = await provider.getSigner();
        } catch {
          /* ignore */
        }
      }
      updateUI();
      return chainIdNum === CFG.chainId;
    } catch (e) {
      console.warn(e);
      if (rethrow) throw e;
      return false;
    }
  }

  function publicContract() {
    const p = new ethers.JsonRpcProvider(CFG.rpcUrl, CFG.chainId, {
      staticNetwork: ethers.Network.from(CFG.chainId),
    });
    return new ethers.Contract(CFG.contractAddress, ABI, p);
  }

  function writeContract() {
    if (!signer) throw new Error("Connect wallet first");
    return new ethers.Contract(CFG.contractAddress, ABI, signer);
  }

  function wireDrop(zoneId, inputId, onFile) {
    const zone = $(zoneId);
    const input = $(inputId);
    zone.addEventListener("click", () => input.click());
    zone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        input.click();
      }
    });
    ["dragenter", "dragover"].forEach((ev) => {
      zone.addEventListener(ev, (e) => {
        e.preventDefault();
        zone.classList.add("drag");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      zone.addEventListener(ev, (e) => {
        e.preventDefault();
        zone.classList.remove("drag");
      });
    });
    zone.addEventListener("drop", (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) onFile(f);
    });
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      if (f) onFile(f);
    });
  }

  async function onStampFile(file) {
    $("file-meta").textContent = `${file.name} · hashing…`;
    $("hash-out").textContent = "…";
    $("btn-copy-hash").classList.add("hidden");
    $("btn-stamp").disabled = true;
    setStatus("");
    try {
      currentHash = await sha256File(file);
      $("hash-out").textContent = currentHash;
      $("file-meta").textContent = `${file.name} · ${(file.size / 1024).toFixed(1)} KB`;
      $("btn-copy-hash").classList.remove("hidden");
      if (!$("label").value.trim()) $("label").value = file.name.slice(0, 80);
      updateStampButton();
      setStatus("Ready — connect wallet, then stamp");
    } catch (e) {
      currentHash = null;
      $("hash-out").textContent = "—";
      setStatus(errMsg(e), "err");
    }
  }

  async function onVerifyFile(file) {
    $("file-meta-v").textContent = `${file.name} · hashing…`;
    try {
      const h = await sha256File(file);
      $("file-meta-v").textContent = `${file.name} · ${(file.size / 1024).toFixed(1)} KB`;
      $("hash-in").value = h;
      await verify(h);
    } catch (e) {
      $("verify-out").innerHTML = `<div class="verify-card missing"><h3>Hash failed</h3><p>${esc(errMsg(e))}</p></div>`;
    }
  }

  async function stamp() {
    if (!currentHash) {
      toast("Choose a file first");
      return;
    }
    try {
      if (!address) {
        const ok = await connect();
        if (!ok || !address) {
          setStatus("Connect wallet, then stamp again");
          return;
        }
      }

      setStatus("Checking network…");
      const onMonad = await trySwitchMonad(false);
      if (!onMonad) {
        setStatus(
          `Switch to <strong>Monad Testnet</strong> (chain ${CFG.chainId}). <button type="button" id="btn-switch" class="linkish">Try switch</button>`,
          "err"
        );
        $("btn-switch")?.addEventListener("click", async () => {
          try {
            const ok = await trySwitchMonad(true);
            toast(ok ? "On Monad Testnet" : "Add Monad Testnet in wallet");
            if (ok) stamp();
          } catch (e) {
            toast(errMsg(e));
          }
        });
        return;
      }

      await refreshSession();
      if (!signer) {
        provider = new ethers.BrowserProvider(eth, "any");
        signer = await provider.getSigner();
      }

      setStatus("Confirm in wallet…");
      $("btn-stamp").disabled = true;
      const c = writeContract();
      const label = ($("label").value || "").trim().slice(0, 80);
      const tx = await c.stamp(currentHash, label);
      setStatus(`Submitted ${shortAddr(tx.hash)}…`);
      const rc = await tx.wait();
      setStatus(
        `Stamped. <a href="${CFG.explorerTx}${rc.hash}" target="_blank" rel="noopener">View tx</a>`,
        "ok"
      );
      toast("Stamp confirmed");
      await loadMyStamps();
    } catch (e) {
      console.error(e);
      setStatus(errMsg(e), "err");
      toast("Stamp failed");
    } finally {
      updateStampButton();
    }
  }

  async function verify(hashInput) {
    const h = normalizeHash(hashInput ?? $("hash-in").value);
    if (!h) {
      $("verify-out").innerHTML = `<div class="verify-card missing"><h3>Invalid hash</h3><p>Need SHA-256 hex (0x + 64 chars).</p></div>`;
      return;
    }
    try {
      $("verify-out").innerHTML = `<p class="empty">Looking up…</p>`;
      const c = publicContract();
      const count = Number(await c.countByHash(h));
      if (count === 0) {
        $("verify-out").innerHTML = `
          <div class="verify-card missing">
            <h3>Not found</h3>
            <p>No stamp for this hash yet.</p>
            <dt>Hash</dt><dd>${esc(h)}</dd>
          </div>`;
        return;
      }
      const first = await c.firstStamp(h);
      $("verify-out").innerHTML = `
        <div class="verify-card found">
          <h3>Found · ${count} stamp${count > 1 ? "s" : ""}</h3>
          <dt>First stamped</dt><dd>${esc(formatTime(first.stampedAt))}</dd>
          <dt>Wallet</dt><dd>${esc(first.stamper)}</dd>
          <dt>Label</dt><dd>${esc(first.label || "—")}</dd>
          <dt>Hash</dt><dd>${esc(h)}</dd>
        </div>`;
    } catch (e) {
      console.error(e);
      $("verify-out").innerHTML = `<div class="verify-card missing"><h3>Lookup failed</h3><p>${esc(errMsg(e))}</p></div>`;
    }
  }

  async function loadMyStamps() {
    const box = $("my-stamps");
    if (!address) {
      box.innerHTML = `<p class="empty">Connect wallet to load stamps.</p>`;
      return;
    }
    try {
      box.innerHTML = `<p class="empty">Loading…</p>`;
      const c = publicContract();
      const ids = await c.idsByStamper(address);
      if (!ids.length) {
        box.innerHTML = `<p class="empty">No stamps from this wallet yet.</p>`;
        return;
      }
      const list = [...ids].map(Number).reverse().slice(0, 40);
      const parts = [];
      for (const id of list) {
        const s = await c.getStamp(id);
        parts.push(`
          <div class="stamp-item">
            <div>
              <div class="lbl">${esc(s.label || "Untitled")}</div>
              <div class="hx">${esc(s.fileHash)}</div>
            </div>
            <div class="meta">#${id}<br/>${esc(formatTime(s.stampedAt))}</div>
          </div>`);
      }
      box.innerHTML = parts.join("");
    } catch (e) {
      console.error(e);
      box.innerHTML = `<p class="empty">Could not load. ${esc(errMsg(e))}</p>`;
    }
  }

  function init() {
    if (!isHttp) $("file-banner").classList.remove("hidden");

    $("contract-link").href = CFG.explorerAddress + CFG.contractAddress;
    $("contract-link").textContent = shortAddr(CFG.contractAddress);

    wireDrop("drop", "file", onStampFile);
    wireDrop("drop-v", "file-v", onVerifyFile);

    $("btn-connect").addEventListener("click", (e) => {
      e.preventDefault();
      connect();
    });
    $("btn-stamp").addEventListener("click", () => stamp());
    $("btn-verify").addEventListener("click", () => verify());
    $("btn-refresh").addEventListener("click", () => loadMyStamps());
    $("btn-copy-hash").addEventListener("click", async () => {
      if (!currentHash) return;
      try {
        await navigator.clipboard.writeText(currentHash);
        toast("Hash copied");
      } catch {
        toast("Copy failed");
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
