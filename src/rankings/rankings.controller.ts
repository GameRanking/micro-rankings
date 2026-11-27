import { Controller, Logger } from '@nestjs/common'
import { RankingsService } from './rankings.service'
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices'
import { errorInstance } from '../common/utils/errorInstance'
import { Match } from './interfaces/match.interface'
import type { PayloadMatch } from '../common/interfaces/paylod-match.interface'
const ackErros: string[] = ['E11000'] // erro de duplicidade no bando de dados

@Controller('rankings')
export class RankingsController {
    private readonly logger = new Logger(RankingsController.name)

    constructor(private readonly rankingsService: RankingsService) {}

    @EventPattern('processar-partida')
    async processMatch(
        @Payload() payload: PayloadMatch,
        @Ctx() rawContext: unknown,
    ) {
        const context: RmqContext = rawContext as RmqContext

        const channel = context.getChannelRef()
        const originalMsg = context.getMessage()

        try {
            this.logger.log(`payload: ${JSON.stringify(payload)}`)
            const idMatch: string = payload.idMatch
            const match: Match = payload.match

            await this.rankingsService.processMatch(idMatch, match)
            await channel.ack(originalMsg)
        } catch (error) {
            const message = errorInstance(error)

            const filterAckError = ackErros.filter((ackError) =>
                message.includes(ackError),
            )

            if (filterAckError.length > 0) {
                await channel.ack(originalMsg)
            }
        }
    }
}
