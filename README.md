# HashStamp

**Prove a digital file existed — without uploading it.**

built by **samwissy** · [Spark / BuildAnything](https://buildanything) · **Monad Testnet**

---

## One-liner

HashStamp fingerprints a file in your browser (SHA-256) and timestamps that hash on **Monad**. You keep the file. The chain keeps the **date**, **wallet**, and **hash**.

---

## Problem (personal)

I ship drafts, PDFs, designs, and code constantly. Later people can argue:

- “You didn’t have that then”
- “This version is fake / edited after the fact”
- “I had it first”

Screenshots are weak. Cloud “last modified” can change. Uploading the file to a notary server means **giving the content away**.

I needed a receipt for **this exact file** — private content, public timestamp.

---

## Solution

| Step | What happens |
|------|----------------|
| 1. Hash | File is hashed **only in the browser** (never uploaded) |
| 2. Stamp | One wallet tx stores `hash + label + your address + block time` on Monad |
| 3. Verify | Re-hash the same file (or paste the hash) → lookup onchain |

**What it proves:** this exact byte sequence was known to this wallet at this time.  
**What it does not prove:** that the content is “true” or legally binding by itself — it’s a strong technical receipt.

---

## Live demo flow (for video ≤ 3 min)

1. Open the app via **http://localhost:8765** (`START.bat`) or your hosted URL  
2. Drop a PDF/image → show SHA-256 appear locally  
3. **Connect wallet** → MetaMask/Rabby popup  
4. **Stamp on Monad** → confirm tx → open explorer link  
5. **Verify** with the **same** file → **Found** + timestamp  
6. Verify a **different** file → **Not found**  
7. Say: *“The file never left my machine. Only the hash hit the chain.”*

---

## Onchain details

| Field | Value |
|--------|--------|
| Network | **Monad Testnet** |
| Chain ID | `10143` |
| Contract | `0x9d12E496e241B8412e0842936E0A0b723b06D5B8` |
| Explorer | https://testnet.monadexplorer.com/address/0x9d12E496e241B8412e0842936E0A0b723b06D5B8 |
| RPC | `https://testnet-rpc.monad.xyz` |
| Faucet | https://faucet.monad.xyz |

Contract source: [`contracts/HashStamp.sol`](./contracts/HashStamp.sol)

Core methods:

- `stamp(bytes32 fileHash, string label)` — register a hash  
- `firstStamp(bytes32)` / `countByHash` / `idsByStamper` — verify & list  

---

## Run locally

Wallets **do not inject** on `file://`. Use the server:

```bash
# Windows: double-click START.bat
# or:
python -m http.server 8765
```

Open **http://localhost:8765**

1. Unlock MetaMask or Rabby  
2. Get testnet MON  
3. Connect → stamp a file  

---

## Deploy frontend

Static host (Vercel / Netlify / GitHub Pages):

- Root = this folder  
- No build step  
- Ensure `config.js` has the contract address  

---

## Spark submission fields (copy/paste)

| Field | Text |
|--------|------|
| **Name** | HashStamp |
| **Description** | Timestamp file hashes on Monad without uploading the file |
| **Problem** | I can’t prove when a digital file existed without sharing the file or trusting screenshots |
| **Solution** | Client-side SHA-256 + onchain stamp (hash, wallet, time) on Monad Testnet; verify by re-hashing |
| **Category** | Monad Testnet |
| **Contract address** | `0x9d12E496e241B8412e0842936E0A0b723b06D5B8` |
| **Project URL** | *(your Vercel / hosted link)* |
| **Github repo** | *(your public repo URL)* |
| **Demo video** | *(≤ 3 min — follow demo flow above)* |
| **Post URL** | *(Twitter/X post — use caption below)* |

---

## Why this fits Spark

- **Personal problem** I actually have as a builder  
- **Real onchain action** — not a fake toast  
- **One clear feature** done end-to-end (stamp + verify)  
- **No AI slop UI** — simple product surface  
- **Not a tutorial clone** (not todo / weather / generic NFT mint)  

---

## Stack

- Solidity `HashStamp` on Monad Testnet  
- Static HTML / CSS / JS + ethers.js v6  
- Browser `crypto.subtle` for SHA-256  

---

## License

MIT · built by samwissy
