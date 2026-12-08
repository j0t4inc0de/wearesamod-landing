import { createApp } from './app.js'

const { app, config, deliverTransferNotification } = createApp()

if (deliverTransferNotification) {
  setInterval(() => {
    deliverTransferNotification().catch(() => console.error('Transfer notification worker error'))
  }, 2000).unref()
}

app.listen(config.port, () => {
  console.log(`Pago Fácil backend listening on port ${config.port}`)
})
