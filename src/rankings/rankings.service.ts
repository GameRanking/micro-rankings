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
import {
    History,
    RankingResponse,
} from './interfaces/ranking-response.interface'
import moment from 'moment-timezone'
import { Challenge } from './interfaces/challenge.interface'
import _ from 'lodash'

@Injectable()
export class RankingsService {
    private readonly logger = new Logger(RankingsService.name)
    private clientAdminBackend
    private clientChallenge
    constructor(
        @InjectModel('Ranking') private readonly challengeModel: Model<Ranking>,
        private clientProxyGameRanking: ClientProxyGameRanking,
    ) {
        this.clientAdminBackend =
            this.clientProxyGameRanking.getClientProxyAdminBackendInstance()
        this.clientChallenge =
            this.clientProxyGameRanking.getClientProxyChallengesInstance()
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
            this.logger.error(`error-process-match: ${message}`)
            throw new RpcException(message)
        }
    }

    async findRankings(idCategory: string, dateRef: string) {
        this.logger.log(`idCategoria: ${idCategory} dataRef: ${dateRef}`)
        try {
            if (!dateRef) {
                dateRef = moment().tz('America/Sao_Paulo').format('YYY-MM-DD')
                this.logger.log(`dataRef-moment: ${dateRef}`)
            }
            /* recuperou os registros de partidas processadas com base na categoria,
                filtrando a categoria recebia na requisição
            */
            const rankingRecords = await this.challengeModel
                .find()
                .where('category')
                .equals(idCategory)
                .exec()

            /*  recupera todos os desafios com data menor ou igual 
                á data que recebemos na requisição. Somente recuperar desafios 
                que estiverem com o status igual a 'REALIZADO' e filtrando a categoria 
             */
            const challenges: Challenge[] = await this.clientChallenge
                .send('consultar-desafios-realizados', {
                    idCategory: idCategory,
                    dateRef: dateRef,
                })
                .toPromise()

            /* loop nos registros que foi recuperado do ranking (partidas processadas)
            e descarta os registros (com base no id do desafio) que não retornaram
            no objeto challenges
            */
            _.remove(rankingRecords, function (item) {
                return (
                    challenges.filter(
                        (challenge) => challenge._id == item.challenge,
                    ).length == 0
                )
            })
            this.logger.log(
                `registros-rankings: ${JSON.stringify(rankingRecords)}`,
            )

            // Agrupar por jogador
            const result = _(rankingRecords)
                .groupBy('player')
                .map((items, key) => ({
                    player: key,
                    history: _.countBy(items, 'event'),
                    points: _.sumBy(items, 'points'),
                }))
                .value()

            this.logger.log(`resultado: ${JSON.stringify(result)}`)

            const orderedResult = _.orderBy(result, 'points', 'desc')

            this.logger.log(
                `resultado-ordenado: ${JSON.stringify(orderedResult)}`,
            )
            const rankingResponseList: RankingResponse[] = []

            orderedResult.map(function (item, index) {
                const rankingResponse: RankingResponse = {}
                rankingResponse.player = item.player
                rankingResponse.position = index + 1
                rankingResponse.score = item.points

                const history: History = {}
                history.victories = item.history.VITORIA
                    ? item.history.VITORIA
                    : 0
                history.defeats = item.history.DERROTA
                    ? item.history.DERROTA
                    : 0
                rankingResponse.matchHistory = history

                rankingResponseList.push(rankingResponse)
            })

            return rankingResponseList
        } catch (error) {
            const message = errorInstance(error)
            this.logger.error(`error: ${JSON.stringify(message)}`)
            throw new RpcException(message)
        }
    }
}
