import { createApp } from './app.js'

const { app, config } = createApp()

app.listen(config.port, () => {
  console.log(`Pago Fácil backend listening on port ${config.port}`)
})
