import { Injectable, Logger } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model } from 'mongoose'
import { Ranking } from './interfaces/ranking.schema'
import { Match } from './interfaces/match.interface'
import { EventName } from './event-name.enum'
import { errorInstance } from '../common/utils/errorInstance'
import { RpcException } from '@nestjs/microservices'
import { ClientProxyGameRanking } from '../proxyrmq/client-proxy'
import { Category } from './interfaces/category.interface'

@Injectable()
export class RankingsService {
    private readonly logger = new Logger(RankingsService.name)
    private clientAdminBackend

    constructor(
        @InjectModel('Ranking') private readonly challengeModel: Model<Ranking>,
        private clientProxyGameRanking: ClientProxyGameRanking,
    ) {
        this.clientAdminBackend =
            this.clientProxyGameRanking.getClientProxyAdminBackendInstance()
    }

    async processMatch(idMatch: string, match: Match): Promise<void> {
        try {
            const category: Category = await this.clientAdminBackend
                .send('consultar-categorias', match.category)
                .toPromise()
            this.logger.log(`categoria: ${JSON.stringify(category)}`)

            await Promise.all(
                match.players.map(async (player) => {
                    const ranking = new this.challengeModel()

                    ranking.category = match.category
                    ranking.challenge = match.challenge

                    ranking.match = idMatch
                    ranking.player = player

                    const eventName =
                        player === match.def
                            ? EventName.VITORIA
                            : EventName.DERROTA
                    const event = category.events?.find(
                        (event) => event.name === eventName,
                    )

                    if (!event)
                        throw new Error(
                            `Evento ${eventName} não encontrado para a categoria ${match.category}`,
                        )

                    ranking.event = eventName
                    ranking.operation = event.operation
                    ranking.points = event.value

                    this.logger.log(`ranking: ${JSON.stringify(ranking)}`)
                    await ranking.save()
                }),
            )
        } catch (error) {
            const message = errorInstance(error)
            this.logger.error(` error-process-match: ${message}`)
            throw new RpcException(message)
        }
    }
}
