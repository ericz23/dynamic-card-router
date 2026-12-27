// Issuer amounts are in dollars. The annual comparison converts them to integer cents.
export type Credit = {
  label: string
  dollars?: number
  points?: number
  times?: number
  years?: number
  condition?: string
  // The same reimbursement (e.g. a single membership) can only be used once.
  group?: string
}

export type Benefits = {
  fee: number
  credits?: Credit[]
  perks?: string[]
  unavailable?: string
  source?: string
}
