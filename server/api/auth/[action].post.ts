import {
  confirmationSchema,
  loginSchema,
  passwordResetSchema,
  recoverySchema,
  registrationSchema,
} from '~/shared/auth.schema'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const client = await clinicClient(event)

  switch (getRouterParam(event, 'action')) {
    case 'login': {
      const body = await readAuthBody(event, loginSchema)
      const { error } = await client.auth.signInWithPassword(body)
      if (error?.status === 429)
        throw createError({
          statusCode: 429,
          statusMessage: 'Too many attempts. Please try again later.',
        })
      if (error)
        throw createError({
          statusCode: 401,
          statusMessage: 'Check your credentials and verify your email.',
        })
      break
    }
    case 'register': {
      const { name, email, password, clinicId } = await readAuthBody(event, registrationSchema)
      const clinics = await client.rpc('registration_clinics')
      if (clinics.error)
        throw createError({
          statusCode: 503,
          statusMessage: 'Registration is temporarily unavailable.',
        })
      if (!clinics.data.some((clinic) => clinic.id === clinicId))
        throw createError({
          statusCode: 400,
          statusMessage: 'Choose a valid clinic.',
        })
      const { error } = await client.auth.signUp({
        email,
        password,
        options: { data: { name, clinic_id: clinicId } },
      })
      if (error)
        throw createError({
          statusCode: error.status === 429 ? 429 : 400,
          statusMessage:
            'Registration could not be completed. Check your details or try again later.',
        })
      break
    }
    case 'confirm': {
      const { token } = await readAuthBody(event, confirmationSchema)
      const { error } = await client.auth.verifyOtp({ token_hash: token, type: 'email' })
      if (error)
        throw createError({
          statusCode: 400,
          statusMessage: 'This confirmation link is invalid or expired.',
        })
      break
    }
    case 'recover': {
      const { email } = await readAuthBody(event, recoverySchema)
      await client.auth.resetPasswordForEmail(email)
      break
    }
    case 'reset': {
      const { token, password } = await readAuthBody(event, passwordResetSchema)
      const { error: verificationError } = await client.auth.verifyOtp({
        token_hash: token,
        type: 'recovery',
      })
      if (verificationError)
        throw createError({
          statusCode: 400,
          statusMessage: 'This reset link is invalid or expired.',
        })
      const { error: passwordError } = await client.auth.updateUser({ password })
      const { error: signOutError } = await client.auth.signOut({ scope: 'global' })
      if (passwordError || signOutError)
        throw createError({
          statusCode: 400,
          statusMessage: 'The reset could not be completed. Request a new reset link.',
        })
      break
    }
    case 'logout': {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error && error.name !== 'AuthSessionMissingError')
        throw createError({
          statusCode: 503,
          statusMessage: 'Sign out could not be completed. Please try again.',
        })
      break
    }
    default:
      throw createError({ statusCode: 404, statusMessage: 'Unknown authentication action.' })
  }

  return { ok: true }
})
