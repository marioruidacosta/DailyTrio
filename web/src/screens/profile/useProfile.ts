import { useCallback, useEffect, useState } from 'react'
import type { BlockedPlayer, CodeMode, MyStats, Profile, SessionState } from '../../api/types'
import { accountMessage } from '../../app/accountMessage'
import { useServices } from '../../app/servicesContext'
import { useAccountAction } from '../../app/useAccountAction'

const USERNAME = /^[A-Za-z0-9_]{3,20}$/
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
/** Supabase lets a project set its email code length anywhere from 6 to 10 digits (ours sends 8). */
const MIN_CODE = 6
const MAX_CODE = 10

/** Everything the profile screens share: who is signed in, their profile, and the unsent drafts. */
export function useProfile() {
  const { account } = useServices()
  const action = useAccountAction()
  const { run } = action
  const [session, setSession] = useState<SessionState | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileLoaded, setProfileLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [stats, setStats] = useState<MyStats | null>(null)
  const [email, setEmailState] = useState('')
  const [code, setCodeState] = useState('')
  const [codeMode, setCodeMode] = useState<CodeMode | null>(null)
  const [terms, setTerms] = useState(false)
  const [username, setUsernameState] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [blocked, setBlocked] = useState<BlockedPlayer[]>([])
  const [blockedLoaded, setBlockedLoaded] = useState(false)
  const [blockedError, setBlockedError] = useState<string | null>(null)

  const userId = session?.userId ?? null
  const signedIn = session !== null && session.userId !== null && !session.isAnonymous

  // The current state arrives first. Nothing async runs here: the listener runs inside the auth lock.
  useEffect(() => account.onSession(setSession), [account])

  const loadStats = useCallback(() => {
    // Stats are decoration: a failure leaves the ones already shown.
    account.myStats().then(setStats, () => undefined)
  }, [account])

  const loadProfile = useCallback(
    async (quiet: boolean) => {
      try {
        const mine = await account.myProfile()
        setProfile(mine)
        setProfileLoaded(true)
        setLoadError(null)
        if (mine) loadStats()
      } catch (e) {
        if (!quiet) setLoadError(accountMessage(e))
      }
    },
    [account, loadStats],
  )

  useEffect(() => {
    if (!signedIn) {
      setProfile(null)
      setProfileLoaded(false)
      setStats(null)
      setBlocked([])
      setBlockedLoaded(false)
      setRenaming(false)
      return
    }
    void loadProfile(false)
  }, [signedIn, userId, loadProfile])

  // An installed app comes back to the front with old numbers: read them again, silently.
  useEffect(() => {
    if (!signedIn) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadProfile(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [signedIn, loadProfile])

  /** Not behind the busy guard, so a retry is never skipped. */
  const loadBlocked = useCallback(async () => {
    setBlockedError(null)
    try {
      setBlocked(await account.myBlocks())
      setBlockedLoaded(true)
    } catch (e) {
      setBlockedError(accountMessage(e))
    }
  }, [account])

  const forgetDrafts = () => {
    setEmailState('')
    setCodeState('')
    setCodeMode(null)
    setTerms(false)
    setUsernameState('')
    setRenaming(false)
  }

  const clear = action.clear
  const changeEmail = () => {
    setCodeMode(null)
    setCodeState('')
    clear()
  }

  const emailValid = EMAIL.test(email.trim())
  const usernameValid = USERNAME.test(username)
  const busy = action.busy

  return {
    signedIn,
    needsUsername: signedIn && profileLoaded && profile === null,
    session,
    profile,
    profileLoaded,
    loadError,
    stats,
    renaming,
    busy,
    message: action.message,
    clearMessage: clear,

    email,
    code,
    codeMode,
    terms,
    username,
    usernameValid,
    canSendCode: !busy && emailValid && terms,
    canVerify: !busy && codeMode !== null && code.length >= MIN_CODE && code.length <= MAX_CODE,
    canClaim: !busy && usernameValid,
    setEmail: (v: string) => {
      setEmailState(v)
      clear()
    },
    setTerms,
    setCode: (v: string) => {
      setCodeState(v.replace(/\D/g, '').slice(0, MAX_CODE))
      clear()
    },
    setUsername: (v: string) => {
      setUsernameState(v)
      clear()
    },
    changeEmail,

    /** Also the resend: asks for a new code for the same email. */
    sendCode: () => {
      if (!emailValid || !terms) return Promise.resolve()
      return run(async () => {
        const mode = await account.sendCode(email.trim().toLowerCase())
        setCodeMode(mode)
        setCodeState('')
      }).then(() => undefined)
    },
    verifyCode: () => {
      if (codeMode === null) return Promise.resolve()
      return run(async () => {
        await account.verifyCode(email.trim().toLowerCase(), code, codeMode)
        setCodeMode(null)
        setCodeState('')
      }).then(() => undefined)
    },
    claimUsername: () =>
      run(async () => {
        const claimed = await account.claimUsername(username)
        setProfile(claimed)
        setProfileLoaded(true)
        setRenaming(false)
        loadStats()
      }).then(() => undefined),
    startRename: () => {
      if (!profile) return
      setUsernameState(profile.username)
      setRenaming(true)
      clear()
    },
    cancelRename: () => {
      setRenaming(false)
      clear()
    },
    /** True when the server accepted the avatar. */
    chooseAvatar: (id: number) =>
      run(async () => {
        setProfile(await account.setAvatarBuiltin(id))
        return true
      }),
    /** The photo screen uploaded a photo: read the profile again for its address. */
    refresh: () => loadProfile(false),
    signOut: () =>
      run(async () => {
        await account.signOut()
        forgetDrafts()
      }).then(() => undefined),
    deleteAccount: () =>
      run(async () => {
        await account.deleteAccount()
        forgetDrafts()
      }).then(() => undefined),

    blocked,
    blockedLoaded,
    blockedError,
    loadBlocked,
    unblock: (id: string) =>
      run(async () => {
        await account.unblock(id)
        setBlocked((list) => list.filter((p) => p.userId !== id))
      }).then(() => undefined),
  }
}

export type ProfileModel = ReturnType<typeof useProfile>
