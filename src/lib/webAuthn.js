// src/lib/webAuthn.js
//
// Client-side WebAuthn (passkey) utilities — Face ID / Touch ID / Windows Hello.
// Credential IDs are stored in Firestore under users/{uid}.passkeyCredentialId.
// No server-side signature verification: possession of the platform credential
// (device + biometric) is the security gate, appropriate for a school portal.

import { db } from '../firebase';
import { doc, getDoc, updateDoc, deleteField } from 'firebase/firestore';

// iOS Safari requires rpId to be the eTLD+1 (base domain), not www.example.com.
// In dev (localhost / 127.0.0.1) use the hostname as-is.
const getRpId = () => {
  const h = window.location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]') return h;
  const parts = h.split('.');
  return parts.length >= 2 ? parts.slice(-2).join('.') : h;
};

const bufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let str = '';
  for (let i = 0; i < bytes.byteLength; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str);
};

const base64ToBuffer = (base64) => {
  const str = atob(base64);
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i);
  return bytes.buffer;
};

export const isWebAuthnSupported = () =>
  typeof window !== 'undefined' &&
  !!window.PublicKeyCredential &&
  !!navigator.credentials?.create;

export const getPasskeyCredentialId = async (uid) => {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.data()?.passkeyCredentialId ?? null;
  } catch {
    return null;
  }
};

export const hasPasskey = async (uid) => !!(await getPasskeyCredentialId(uid));

// Register a new platform passkey for the given user and store the credential
// ID in Firestore. Throws if the user cancels or the device doesn't support it.
export const registerPasskey = async (uid, userEmail, displayName) => {
  if (!isWebAuthnSupported()) throw new Error('WebAuthn not supported on this device.');

  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = new TextEncoder().encode(uid);

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'PBHS JROTC Portal',
        id: getRpId(),
      },
      user: {
        id: userId,
        name: userEmail,
        displayName: displayName || userEmail,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },   // ES256
        { type: 'public-key', alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
      },
      timeout: 60000,
    },
  });

  if (!credential) throw new Error('No credential returned.');

  const credentialId = bufferToBase64(credential.rawId);
  await updateDoc(doc(db, 'users', uid), { passkeyCredentialId: credentialId });
  return credentialId;
};

// Challenge the stored credential. Returns true if the user passes biometrics.
// credentialId is the base64 string retrieved from Firestore.
export const verifyPasskeyById = async (credentialId) => {
  if (!isWebAuthnSupported() || !credentialId) return false;

  const challenge = crypto.getRandomValues(new Uint8Array(32));

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: getRpId(),
      allowCredentials: [{
        type: 'public-key',
        id: base64ToBuffer(credentialId),
      }],
      userVerification: 'required',
      timeout: 60000,
    },
  });

  return !!assertion;
};

export const removePasskey = async (uid) => {
  await updateDoc(doc(db, 'users', uid), { passkeyCredentialId: deleteField() });
};
