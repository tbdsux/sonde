// Browser side of passkeys: turns the server's options into a credential, as JSON for the next oRPC call.
// Needs a secure context (https, or http://localhost) and a browser with the WebAuthn JSON helpers.
function assertSupported() {
  if (typeof PublicKeyCredential === "undefined" || !("parseCreationOptionsFromJSON" in PublicKeyCredential)) {
    throw new Error("This browser can't use passkeys here. Use a current browser over https.");
  }
}

export async function createPasskeyCredential(options: PublicKeyCredentialCreationOptionsJSON) {
  assertSupported();

  const credential = await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) });

  // create() with `publicKey` resolves to a PublicKeyCredential, or rejects (cancelled, timed out).
  return (credential as PublicKeyCredential).toJSON() as RegistrationResponseJSON;
}

export async function getPasskeyCredential(options: PublicKeyCredentialRequestOptionsJSON) {
  assertSupported();

  const credential = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });

  return (credential as PublicKeyCredential).toJSON() as AuthenticationResponseJSON;
}

// The browser's own messages for these are long and generic.
export function passkeyErrorMessage(error: Error) {
  if (error.name === "NotAllowedError") {
    return "The passkey request was cancelled or timed out.";
  }

  if (error.name === "InvalidStateError") {
    return "This device already has a passkey for your account.";
  }

  return error.message;
}
