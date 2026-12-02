import { ChallengeStatus } from '../challenge-status.enum'

export interface Challenge {
    _id: string
    dateTimeChallenge: Date
    status: ChallengeStatus
    dateTimeRequest: Date
    dateTimeResponse?: Date
    requester: string
    category: string
    match?: string
    players: string[]
}
