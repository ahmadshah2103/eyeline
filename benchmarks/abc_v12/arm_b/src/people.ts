import type { Person } from './types'

export const PEOPLE: Person[] = [
  { id: 'maya', name: 'Maya Chen', role: 'Staff SRE', initials: 'MC' },
  { id: 'jordan', name: 'Jordan Hale', role: 'Payments engineer', initials: 'JH' },
  { id: 'priya', name: 'Priya Shah', role: 'Search engineer', initials: 'PS' },
  { id: 'luis', name: 'Luis Ortega', role: 'Auth engineer', initials: 'LO' },
  { id: 'elena', name: 'Elena Voss', role: 'Platform engineer', initials: 'EV' },
  { id: 'noah', name: 'Noah Kim', role: 'Payments engineer', initials: 'NK' },
  { id: 'amina', name: 'Amina Farouk', role: 'Search engineer', initials: 'AF' },
  { id: 'theo', name: 'Theo Brandt', role: 'Auth engineer', initials: 'TB' },
  { id: 'sofia', name: 'Sofia Alvarez', role: 'SRE', initials: 'SA' },
  { id: 'kenji', name: 'Kenji Watanabe', role: 'Platform engineer', initials: 'KW' },
  { id: 'harper', name: 'Harper Quinn', role: 'Payments engineer', initials: 'HQ' },
  { id: 'imani', name: 'Imani Brooks', role: 'Search engineer', initials: 'IB' },
]

export const CURRENT_USER_ID = 'maya'

export function personById(id: string): Person {
  const person = PEOPLE.find((entry) => entry.id === id)
  if (!person) {
    return { id, name: 'Unknown', role: 'Engineer', initials: '?' }
  }
  return person
}
