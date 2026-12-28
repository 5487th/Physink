// Shared display metadata and allowed model IDs. Only the server decides access.
export const cloudIds = ['club', 'school'] as const
export type Remote = (typeof cloudIds)[number]
export type Provider = Remote | 'local'
export type ModelOption = { id: string; name: string; vision: boolean }
export type ModelCapabilities = { vision: boolean; streaming: boolean; structured: boolean }
export type Availability = Partial<Record<Remote, { available: boolean; models: ModelOption[] }>>
type Profile = {
  name: string
  short: string
  description: [string, string]
  models: ModelOption[]
  access: 'personal' | 'managed' | 'device'
}
const model = (id: string, name: string, vision = true): ModelOption => ({ id, name, vision })
export const profiles: Record<Provider, Profile> = {
  club: {
    name: 'Hack Club AI',
    short: 'Hack Club',
    access: 'personal',
    description: ['Read sketches and ask questions with Qwen.', 'ስዕሎችን በQwen ያንብቡና ይጠይቁ።'],
    models: [
      model('qwen/qwen3-vl-30b-a3b-instruct', 'Qwen3 VL · 30B'),
      model('qwen/qwen3-vl-8b-instruct', 'Qwen3 VL · 8B'),
    ],
  },
  school: {
    name: 'Mistral AI',
    short: 'Mistral',
    access: 'managed',
    description: ['School-managed diagram reading and tutoring.', 'በትምህርት ቤት የሚተዳደር የስዕል ንባብና ትምህርት።'],
    models: [model('mistral-small-latest', 'Mistral Small')],
  },
  local: {
    name: 'Local Qwen',
    short: 'Qwen',
    access: 'device',
    description: [
      'Private drawing analysis and tutoring on this computer.',
      'በዚህ ኮምፒውተር ላይ የግል ስዕል ትንተናና ትምህርት።',
    ],
    models: [model('Qwen3.5-2B-Q4_K_M', 'Qwen3.5 · 2B · Q4_K_M')],
  },
}
export const providerName = (id: Provider) => profiles[id].name
export const isRemote = (id: string): id is Remote => cloudIds.some((p) => p === id)
