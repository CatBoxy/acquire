// lib/i18n/es.ts
//
// All UI strings for the Acquire companion app. Default language: es-AR
// (rioplatense). Imperatives directed at the user lean rioplatense
// ("elegí", "comprá", "robá"); nouns and labels stay neutral.
//
// Two flavors of entry:
//   - plain strings: `welcome: 'Bienvenido'`
//   - template functions: `joined: (name: string) => `${name} entró`
//
// Currency formatting helper lives at the bottom.

export const fmtMoney = (n: number): string =>
  `$${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;

export const es = {
  common: {
    yes: 'Sí',
    no: 'No',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    ok: 'Aceptar',
    back: 'Volver',
    next: 'Siguiente',
    continue: 'Continuar',
    loading: 'Cargando…',
    error: 'Error',
    you: 'Vos',
  },

  landing: {
    title: 'Acquire',
    subtitle: 'Compañero digital para tu partida',
    createRoom: 'Crear sala',
    joinRoom: 'Unirme a una sala',
    codeLabel: 'Código de sala',
    codePlaceholder: 'ABCD',
    nameLabel: 'Tu nombre',
    namePlaceholder: 'Ingresá tu nombre',
    join: 'Entrar',
    create: 'Crear',
  },

  lobby: {
    title: (code: string) => `Sala ${code}`,
    waitingForPlayers: 'Esperando jugadores',
    playerCount: (count: number, max: number) => `${count} de ${max}`,
    minPlayersWarning: 'Se necesitan al menos 3 jugadores',
    maxPlayersReached: 'La sala está completa',
    startGame: 'Iniciar partida',
    copyCode: 'Copiar código',
    codeCopied: 'Código copiado',
    shareInstructions: 'Compartí este código con los demás jugadores',
    leaveRoom: 'Salir de la sala',
    youAreHost: 'Sos el anfitrión',
    seatNumber: (n: number) => `Asiento ${n}`,
    publicStocks: 'Acciones públicas',
    publicStocksHint: 'Los jugadores pueden ver las acciones de los demás',
    dividendsLabel: 'Dividendos',
    dividendsHint: 'Los jugadores reciben dividendos de cadenas activas (tamaño ≥5) al inicio de cada turno',
    onlineModeLabel: 'Modo online',
    onlineModeHint: 'El app reparte las fichas automáticamente',
    tileMarketLabel: 'Mercado de fichas',
    tileMarketHint: 'Los jugadores eligen del mercado público en lugar de robar a ciegas',
  },

  game: {
    yourTurn: 'Tu turno',
    waitingFor: (name: string) => `Esperando a ${name}`,
    currentTurn: (name: string) => `Turno de ${name}`,
    phasePlace: 'Colocá una ficha',
    phaseBuy: 'Comprá acciones (hasta 3)',
    phaseDraw: 'Robá una ficha',
    bagRemaining: (count: number) => `${count} ficha${count === 1 ? '' : 's'} en la bolsa`,
    hand: 'Tu mano',
    money: 'Plata',
    stocks: 'Acciones',
    endTurn: 'Terminar turno',
    skipBuy: 'No comprar',
    announceEnd: 'Anunciar fin de partida',
    continueGame: 'Continuar',
    log: 'Historial',
    players: 'Jugadores',
    board: 'Tablero',
    revertPlacement: 'Revertir colocación',
    tileMarket: 'Mercado',
    tileMarketEmpty: 'Mercado vacío',
  },

  chain: {
    inactive: 'Inactiva',
    active: 'Activa',
    safe: 'Segura',
    size: 'Tamaño',
    pricePerShare: 'Precio por acción',
    stocksRemaining: (count: number) => `${count} acción${count === 1 ? '' : 'es'} disponible${count === 1 ? '' : 's'}`,
    hq: 'Sede',
    tier: {
      economica: 'Económica',
      standard:  'Estándar',
      premium:   'Premium',
    },
  },

  decisions: {
    foundChain: {
      title: 'Fundá una cadena',
      description: 'Elegí qué cadena fundar con las fichas conectadas',
      foundButton: (name: string) => `Fundar ${name}`,
      founderBonus: 'Recibís 1 acción gratis como bonificación de fundación',
      noChainsAvailable: 'No hay cadenas disponibles. Todas las sedes están en uso.',
    },
    mergerSurvivor: {
      title: 'Elegí la cadena sobreviviente',
      description: 'Hay empate en tamaño. Como creaste la fusión, elegí cuál sobrevive.',
      choose: (name: string) => `${name} sobrevive`,
    },
    acquiredStock: {
      title: (chainName: string) => `Tus acciones de ${chainName}`,
      subtitle: (chainName: string, survivorName: string) =>
        `${chainName} fue adquirida por ${survivorName}`,
      pricePerShare: (price: number) => `Precio por acción: ${fmtMoney(price)}`,
      youHold: (count: number) => `Tenés ${count} acción${count === 1 ? '' : 'es'}`,
      keep: 'Conservar',
      sell: 'Vender',
      trade: 'Intercambiar (2 → 1)',
      tradeExplanation: 'Cada 2 acciones de la adquirida = 1 acción de la sobreviviente',
      mustBeEven: 'El intercambio debe ser un número par',
      totalMismatch: (held: number, total: number) =>
        `Total ${total} no coincide con tus ${held} acciones`,
      sellProceeds: (amount: number) => `Recibirás ${fmtMoney(amount)} por la venta`,
      tradeReceives: (count: number) => `Recibirás ${count} acción${count === 1 ? '' : 'es'} de la sobreviviente`,
      confirm: 'Confirmar',
      tradeUnavailable: 'La sobreviviente no tiene acciones en la banca',
    },
    buyStocks: {
      title: 'Comprá hasta 3 acciones',
      maxThree: 'Total máximo: 3',
      yourMoney: (amount: number) => `Tu plata: ${fmtMoney(amount)}`,
      totalCost: (cost: number) => `Costo total: ${fmtMoney(cost)}`,
      insufficient: 'No te alcanza la plata',
      noStockAvailable: (name: string) => `${name} no tiene acciones disponibles`,
      confirmPurchase: 'Comprar',
      skipPurchase: 'No comprar',
    },
    drawTile: {
      prompt: '¿Qué ficha robaste?',
      enterTile: 'Ingresá el código (ej: F5)',
      confirm: 'Robar',
      drawDigital: (n: number) => n === 1 ? 'Robar 1 ficha' : `Robar ${n} fichas`,
      pickFromMarket: 'Elegí una ficha del mercado',
      discardUnplayable: 'Descartar fichas imposibles',
      unplayableExplanation: 'Estas fichas fusionarían dos cadenas seguras y son imposibles de jugar. Descartalas y robá reemplazo.',
    },
    waiting: {
      foundChain: (player: string) => `${player} está eligiendo qué cadena fundar`,
      mergerSurvivor: (player: string) => `${player} está eligiendo la cadena sobreviviente`,
      acquiredStock: (player: string, chain: string) =>
        `${player} está resolviendo sus acciones de ${chain}`,
      generic: (player: string) => `Esperando a ${player}…`,
    },
  },

  log: {
    playerJoined: (name: string) => `${name} se unió a la sala`,
    playerLeft: (name: string) => `${name} se fue de la sala`,
    gameStarted: 'La partida comenzó',
    seatOrderDecided: (firstPlayer: string) => `${firstPlayer} arranca`,
    tilePlaced: (name: string, tile: string) => `${name} colocó la ficha ${tile}`,
    tileIndependent: (tile: string) => `${tile} queda como ficha independiente`,
    placementSkipped: (name: string) => `${name} no puede colocar ninguna ficha esta vuelta (todas fundarían una 8va cadena)`,
    chainFounded: (name: string, chain: string) => `${name} fundó ${chain}`,
    chainGrew: (chain: string, newSize: number) => `${chain} creció a ${newSize} ficha${newSize === 1 ? '' : 's'}`,
    chainSafe: (chain: string) => `${chain} es ahora una cadena segura`,
    mergerStarted: (mergemaker: string, acquired: string, survivor: string) =>
      `${mergemaker} fusionó ${acquired} con ${survivor}`,
    bonusPaid: (player: string, amount: number, role: 'mayoritario' | 'secundario' | 'terciario') =>
      `${player} recibió ${fmtMoney(amount)} como accionista ${role}`,
    tieSplitPrimary: (players: string[], total: number, each: number) =>
      `Empate por el primer lugar entre ${players.join(' y ')}. Bonificaciones combinadas ${fmtMoney(total)} / ${players.length} = ${fmtMoney(each)} cada uno.`,
    tieSplitSecondary: (players: string[], total: number, each: number) =>
      `Empate por el segundo lugar entre ${players.join(' y ')}. Bonificaciones combinadas ${fmtMoney(total)} / ${players.length} = ${fmtMoney(each)} cada uno.`,
    tieSplitTertiary: (players: string[], each: number) =>
      `Empate por el tercer lugar entre ${players.join(' y ')}. ${fmtMoney(each)} cada uno.`,
    singleStockholder: (player: string, primary: number, tertiary: number) =>
      `${player} es el único accionista: recibe ${fmtMoney(primary)} (mayoritario) + ${fmtMoney(tertiary)} (terciario).`,
    stocksBought: (player: string, count: number, chain: string, cost: number) =>
      `${player} compró ${count} acción${count === 1 ? '' : 'es'} de ${chain} por ${fmtMoney(cost)}`,
    stocksSold: (player: string, count: number, chain: string, amount: number) =>
      `${player} vendió ${count} acción${count === 1 ? '' : 'es'} de ${chain} por ${fmtMoney(amount)}`,
    stocksTraded: (player: string, given: number, received: number, fromChain: string, toChain: string) =>
      `${player} intercambió ${given} de ${fromChain} por ${received} de ${toChain}`,
    stocksKept: (player: string, count: number, chain: string) =>
      `${player} conservó ${count} acción${count === 1 ? '' : 'es'} de ${chain}`,
    founderBonusStock: (player: string, chain: string) =>
      `${player} recibió 1 acción de ${chain} como fundador`,
    founderBonusCash: (player: string, chain: string, amount: number) =>
      `${player} recibió ${fmtMoney(amount)} como bonificación de fundación (no quedaban acciones de ${chain})`,
    tileDrawn: (player: string) => `${player} robó una ficha`,
    unplayableDiscarded: (player: string, tile: string) =>
      `${player} descartó ${tile} (fusionaría dos cadenas seguras)`,
    endAnnounced: (player: string) => `${player} anunció el fin de la partida`,
    finalPayoutsStarted: 'Pagando bonificaciones finales…',
    gameEnded: 'La partida terminó',
    winner: (name: string, amount: number) => `${name} ganó con ${fmtMoney(amount)}`,
    tieWinner: (names: string[], amount: number) =>
      `Empate entre ${names.join(' y ')} con ${fmtMoney(amount)} cada uno`,
  },

  results: {
    title: 'Resultados finales',
    finalStandings: 'Posiciones finales',
    youWon: '¡Ganaste!',
    youTied: 'Empataste',
    youLost: 'Terminó la partida',
    wonBy: (name: string) => `Ganó ${name}`,
    backHome: 'Volver al inicio',
    downloadLog: 'Descargar historial',
    rank: (n: number) => `${n}°`,
    finalMoney: (amount: number) => `${fmtMoney(amount)}`,
  },

  errors: {
    notYourTurn: 'No es tu turno',
    invalidTile: 'Esa ficha no es válida',
    tileNotInHand: 'No tenés esa ficha en la mano',
    tileAlreadyPlayed: 'Esa ficha ya fue jugada o está en otra mano. Verificá.',
    tileNotInBag: 'Esa ficha no está en la bolsa. Verificá.',
    noChainAvailable: 'No hay cadenas disponibles para fundar. Todas las sedes están en uso.',
    safeChainMergerBlocked: 'Esa jugada fusionaría dos cadenas seguras. Imposible.',
    insufficientFunds: 'No te alcanza la plata',
    stockUnavailable: 'Esa cadena no tiene acciones disponibles',
    tooManyStocks: 'Solo podés comprar hasta 3 acciones por turno',
    roomNotFound: 'Sala no encontrada',
    roomFull: 'La sala está completa',
    gameAlreadyStarted: 'La partida ya empezó',
    gameNotStarted: 'La partida todavía no empezó',
    notHost: 'Solo el anfitrión puede iniciar la partida',
    minPlayers: 'Se necesitan al menos 3 jugadores para empezar',
    nameRequired: 'Ingresá tu nombre',
    nameTaken: 'Ese nombre ya está en uso en esta sala',
    invalidCode: 'Código inválido',
    sessionExpired: 'Tu sesión expiró. Volvé a entrar a la sala.',
    networkError: 'Error de conexión. Intentá de nuevo.',
    generic: 'Algo salió mal. Intentá de nuevo.',
  },
} as const;

export type I18n = typeof es;
