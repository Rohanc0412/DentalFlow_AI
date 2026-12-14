export default defineEventHandler(async (event) => {
  const client = await clinicClient(event)
  const { data, error } = await client.rpc('registration_clinics')
  if (error) throw createError({ statusCode: 503, statusMessage: 'Clinics are unavailable.' })
  return data
})
