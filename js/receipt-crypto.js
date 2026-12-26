// Web Crypto ECDSA P-256 (SHA-256) Plan Receipt Signing, Verification & 1-Byte Tamper Detection.
// Private keys are generated strictly non-extractable (extractable: false) inside browser memory
// and NEVER leave the tab or serialize to JSON/localStorage.
// Works identically in modern browsers and Node.js 22+ (globalThis.crypto.subtle).
import { sha256Hex } from "./portfolio-engine.js";

function getSubtle() {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) {
    throw new Error("Web Crypto SubtleCrypto is unavailable in this environment (requires HTTPS or localhost).");
  }
  return subtle;
}

function bytesToBase64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  const b64 = typeof btoa === "function"
    ? btoa(binary)
    : Buffer.from(arr).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(b64u) {
  const clean = String(b64u || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? "" : "=".repeat(4 - (clean.length % 4));
  const padded = clean + pad;
  if (typeof atob === "function") {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, "base64"));
}

/**
 * Compute RFC 7638 canonical JWK thumbprint (SHA-256) for an EC P-256 public key.
 *
 * :param jwk: Public JWK with crv, kty, x, y.
 * :return: Hex SHA-256 thumbprint string.
 */
export function computeJwkThumbprint(jwk) {
  const canonical = JSON.stringify({
    crv: jwk.crv,
    kty: jwk.kty,
    x: jwk.x,
    y: jwk.y,
  });
  return sha256Hex(canonical);
}

/**
 * Ephemeral browser-local ECDSA P-256 receipt signer and standalone verifier.
 */
export class ReceiptCrypto {
  static keyPairPromise = null;

  /**
   * Lazily generate a single ephemeral, non-extractable ECDSA P-256 keypair for this tab.
   *
   * :return: Promise<{privateKey, publicKey, publicJwk, keyThumbprint}>
   */
  static async ensureSessionKeyPair() {
    if (!ReceiptCrypto.keyPairPromise) {
      ReceiptCrypto.keyPairPromise = (async () => {
        const subtle = getSubtle();
        // extractable: false guarantees private key material can never be exported from Web Crypto.
        const pair = await subtle.generateKey(
          { name: "ECDSA", namedCurve: "P-256" },
          false,
          ["sign", "verify"]
        );
        const rawPublicJwk = await subtle.exportKey("jwk", pair.publicKey);
        const publicJwk = {
          kty: rawPublicJwk.kty,
          crv: rawPublicJwk.crv,
          x: rawPublicJwk.x,
          y: rawPublicJwk.y,
        };
        return {
          privateKey: pair.privateKey,
          publicKey: pair.publicKey,
          publicJwk,
          keyThumbprint: computeJwkThumbprint(publicJwk),
        };
      })();
    }
    return ReceiptCrypto.keyPairPromise;
  }

  /**
   * Sign a locked plan's canonical receipt payload using ECDSA P-256 + SHA-256.
   *
   * :param localReceipt: Object from PortfolioEngine.localReceipt(planId).
   * :return: Exportable signed receipt envelope (contains zero private key material).
   */
  static async signLocalReceipt(localReceipt) {
    if (!localReceipt || typeof localReceipt.canonicalPayload !== "string") {
      throw new Error("A locked plan receipt with canonicalPayload is required for ECDSA signing.");
    }
    const subtle = getSubtle();
    const session = await ReceiptCrypto.ensureSessionKeyPair();
    const payloadBytes = new TextEncoder().encode(localReceipt.canonicalPayload);
    const sigBuffer = await subtle.sign(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      session.privateKey,
      payloadBytes
    );
    const signatureB64Url = bytesToBase64Url(new Uint8Array(sigBuffer));
    const payloadSha256 = sha256Hex(localReceipt.canonicalPayload);

    return {
      schema: "bountymesh.signed-plan-receipt.v2",
      algorithm: "ECDSA-P256-SHA256",
      signedAt: new Date().toISOString(),
      planId: localReceipt.planId,
      canonicalPayload: localReceipt.canonicalPayload,
      payloadSha256: payloadSha256,
      publicJwk: session.publicJwk,
      keyThumbprint: session.keyThumbprint,
      signature: signatureB64Url,
    };
  }

  /**
   * Verify any signed BountyMesh receipt envelope (from this session or pasted externally).
   * Checks schema, SHA-256 payload digest, RFC 7638 JWK thumbprint, and ECDSA P-256 signature.
   *
   * :param envelopeOrJson: Signed envelope object or JSON string.
   * :return: Promise<{valid, status, reason, details}>
   */
  static async verifySignedReceipt(envelopeOrJson) {
    let envelope;
    if (typeof envelopeOrJson === "string") {
      try {
        envelope = JSON.parse(envelopeOrJson);
      } catch (err) {
        return {
          valid: false,
          status: "INVALID — MALFORMED JSON",
          reason: `JSON parse failed: ${err.message}`,
          details: null,
        };
      }
    } else {
      envelope = envelopeOrJson;
    }

    if (!envelope || typeof envelope !== "object") {
      return {
        valid: false,
        status: "INVALID — EMPTY RECEIPT",
        reason: "Receipt must be a JSON object.",
        details: null,
      };
    }

    const { canonicalPayload, payloadSha256, publicJwk, keyThumbprint, signature } = envelope;
    if (typeof canonicalPayload !== "string" || !canonicalPayload.length) {
      return {
        valid: false,
        status: "INVALID — MISSING PAYLOAD",
        reason: "Signed receipt is missing canonicalPayload.",
        details: null,
      };
    }
    if (!publicJwk || publicJwk.kty !== "EC" || publicJwk.crv !== "P-256" || !publicJwk.x || !publicJwk.y) {
      return {
        valid: false,
        status: "INVALID — BAD PUBLIC JWK",
        reason: "Receipt publicJwk must be an EC P-256 public key.",
        details: null,
      };
    }
    if (typeof signature !== "string" || signature.length < 16) {
      return {
        valid: false,
        status: "INVALID — MISSING SIGNATURE",
        reason: "Receipt is missing an ECDSA P-256 signature.",
        details: null,
      };
    }

    const recomputedSha256 = sha256Hex(canonicalPayload);
    const shaMatches = recomputedSha256 === payloadSha256;
    const recomputedThumbprint = computeJwkThumbprint(publicJwk);
    const thumbprintMatches = !keyThumbprint || recomputedThumbprint === keyThumbprint;

    let cryptoVerified = false;
    try {
      const subtle = getSubtle();
      const pubKey = await subtle.importKey(
        "jwk",
        { kty: "EC", crv: "P-256", x: publicJwk.x, y: publicJwk.y, ext: true },
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const sigBytes = base64UrlToBytes(signature);
      const payloadBytes = new TextEncoder().encode(canonicalPayload);
      cryptoVerified = await subtle.verify(
        { name: "ECDSA", hash: { name: "SHA-256" } },
        pubKey,
        sigBytes,
        payloadBytes
      );
    } catch (err) {
      return {
        valid: false,
        status: "INVALID — CRYPTO VERIFICATION ERROR",
        reason: `ECDSA verification failed: ${err.message}`,
        details: { shaMatches, thumbprintMatches, recomputedSha256 },
      };
    }

    if (!shaMatches || !thumbprintMatches || !cryptoVerified) {
      const reasons = [];
      if (!shaMatches) reasons.push("canonicalPayload SHA-256 mismatch (payload was modified)");
      if (!thumbprintMatches) reasons.push("JWK thumbprint mismatch");
      if (!cryptoVerified) reasons.push("ECDSA P-256 cryptographic signature check failed");
      return {
        valid: false,
        status: "INVALID — TAMPER DETECTED",
        reason: reasons.join("; "),
        details: {
          shaMatches,
          thumbprintMatches,
          cryptoVerified,
          recomputedSha256,
          declaredSha256: payloadSha256,
          keyThumbprint: recomputedThumbprint,
        },
      };
    }

    return {
      valid: true,
      status: "VALID — ECDSA P-256 VERIFIED",
      reason: `Cryptographic signature, SHA-256 digest (${recomputedSha256.slice(0, 16)}…), and P-256 JWK thumbprint (${recomputedThumbprint.slice(0, 16)}…) all verified intact.`,
      details: {
        shaMatches: true,
        thumbprintMatches: true,
        cryptoVerified: true,
        recomputedSha256,
        keyThumbprint: recomputedThumbprint,
      },
    };
  }

  /**
   * Flip exactly 1 byte inside canonicalPayload to prove deterministic tamper detection.
   * Never mutates the original envelope.
   *
   * :param envelope: Valid signed receipt envelope.
   * :return: Cloned envelope with a single modified character inside canonicalPayload.
   */
  static tamperFlipOneByte(envelope) {
    if (!envelope || typeof envelope.canonicalPayload !== "string" || envelope.canonicalPayload.length === 0) {
      throw new Error("Cannot tamper-test an empty receipt.");
    }
    const raw = envelope.canonicalPayload;
    // Prefer flipping a single digit inside totalExpectedValueUsd or allocatedHours so the change is obvious.
    const idx = raw.indexOf("totalExpectedValueUsd");
    let pos = idx >= 0 ? raw.indexOf(":", idx) + 1 : Math.floor(raw.length / 2);
    while (pos < raw.length && raw[pos] === " ") pos += 1;
    const originalChar = raw[pos];
    let flippedChar;
    if (originalChar >= "0" && originalChar <= "8") {
      flippedChar = String(Number(originalChar) + 1);
    } else if (originalChar === "9") {
      flippedChar = "8";
    } else {
      flippedChar = originalChar === "X" ? "Y" : "X";
    }
    const tamperedPayload = raw.slice(0, pos) + flippedChar + raw.slice(pos + 1);
    return {
      ...envelope,
      canonicalPayload: tamperedPayload,
    };
  }
}