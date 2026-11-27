import { Module } from '@nestjs/common'
import { RankingsModule } from './rankings/rankings.module'
import { MongooseModule } from '@nestjs/mongoose'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ProxyRMQModule } from './proxyrmq/proxyrmq.module'

const createMongoOptions = (configService: ConfigService) => {
    const mongoUri = configService.get<string>('DB_CONNECTION')
    if (!mongoUri) {
        throw new Error('DB_CONNECTION is not configured')
    }

    return { uri: mongoUri }
}

@Module({
    imports: [
        RankingsModule,
        ConfigModule.forRoot({ isGlobal: true }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (configService: ConfigService) =>
                createMongoOptions(configService),
        }),
        ProxyRMQModule,
    ],
    controllers: [],
    providers: [],
})
export class AppModule {}
