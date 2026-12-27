import {
  startRegistration,
  startAuthentication,
  browserSupportsWebAuthn,
} from '@simplewebauthn/browser'

export function passkeys(api) {
  let ready
  const supported = () =>
    window.isSecureContext &&
    browserSupportsWebAuthn() &&
    !!navigator.credentials
  const clear = () => {
    ready = null
  }
  // Start the registration request while the user reads the instructions.
  function prepare(add = true) {
    if (!supported()) return
    const task = { add, until: Date.now() + 80000 }
    ready = task
    task.promise = api(add ? 'register' : 'authStart')
      .then((data) => (task.data = data))
      .catch((err) => {
        task.error = err
      })
    return task
  }
  async function run(add) {
    if (!supported())
      throw Error(
        'Open this site over HTTPS in Chrome, Edge or Safari. You can also use your password.',
      )
    if (!ready || ready.error || ready.add !== add || Date.now() > ready.until)
      prepare(add)
    const current = ready
    if (!current.data) await current.promise
    if (ready !== current) return
    if (current.error) {
      clear()
      throw current.error
    }
    const data = current.data
    // A slow connection can outlast the browser's user activation. Keep the challenge for a fresh tap.
    if (
      navigator.userActivation &&
      !navigator.userActivation.isActive &&
      Date.now() > current.until - 75000
    ) {
      throw Error(
        'Ready. Tap the passkey button again to open your device prompt.',
      )
    }
    clear()
    let response
    try {
      response = await (add ? startRegistration : startAuthentication)({
        optionsJSON: data.options,
      })
    } catch (err) {
      const messages = {
        InvalidStateError:
          'This device already has a passkey. Try signing in with it or choose a different device.',
        NotAllowedError:
          'No passkey selected. Try again with your device lock enabled, or use your password.',
        AbortError: 'Passkey request cancelled. You can try again.',
        SecurityError:
          'Open the original site address in your browser to use passkeys.',
        ConstraintError:
          'Set up a screen lock and use a device that can save passkeys.',
        NotSupportedError:
          'This device cannot save this type of passkey. Use your password or another device.',
      }
      throw Error(
        messages[err.name] ||
          'Could not open the passkey prompt. Try your device browser or sign in with a password.',
      )
    }
    return api(add ? 'confirm' : 'authEnd', { id: data.id, response })
  }
  function updateLabel(user) {
    const credentials = window.PublicKeyCredential
    if (!credentials?.signalCurrentUserDetails) return
    const userId = btoa(user.id)
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
    credentials
      .signalCurrentUserDetails({
        rpId: location.hostname,
        userId,
        name: user.email,
        displayName: user.display,
      })
      .catch(() => {})
  }
  return { prepare, clear, run, supported, updateLabel }
}
