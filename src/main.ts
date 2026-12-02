import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { Logger } from '@nestjs/common'
import { Transport } from '@nestjs/microservices'
import moment from 'moment-timezone'

const logger = new Logger('Main')

async function bootstrap() {
    const user = process.env.RABBITMQ_USER
    const password = process.env.RABBITMQ_PASSWORD
    const host = process.env.RABBITMQ_HOST
    const vhost = process.env.RABBITMQ_VIRTUAL_HOST
    const rmqProtocol = process.env.RABBITMQ_PROTOCOL
    const rmq_queue = process.env.RABBITMQ_QUEUE_RANKINGS

    if (!user || !password || !host || !vhost || !rmqProtocol || !rmq_queue) {
        throw new Error('Missing required RabbitMQ configuration')
    }
    const url = `${rmqProtocol}${user}:${password}@${host}${vhost}`

    const app = await NestFactory.createMicroservice(AppModule, {
        transport: Transport.RMQ,
        options: {
            urls: [url],
            noAck: false,
            queue: rmq_queue,
        },
    })
    Date.prototype.toJSON = function (): any {
        return moment(this)
            .tz('America/Sao_Paulo')
            .format('YYYY-MM-DD HH:mm:ss.SSS')
    }
    await app.listen()
    logger.log('Microservice rankings is listening')
}
void bootstrap()
