import "dotenv/config";
import type { Prisma } from "../src/generated/prisma/client";
import { db } from "../src/lib/db";

interface DetailedExerciseInstruction {
  id: string;
  namePt: string;
  tips: string;
  steps: string[];
}

const DETAILED_INSTRUCTIONS: DetailedExerciseInstruction[] = [
  {
    id: "cmxo57ja7000gjgohcv2sp2wc",
    namePt: "Supino Reto com Barra",
    tips: "Mantenha as escápulas retraídas e deprimidas contra o banco, pés firmes no chão e cotovelos a ~45° do tronco.",
    steps: [
      "Ajuste e posição inicial: Deite no banco reto com os olhos alinhados abaixo da barra no suporte. Apoie totalmente glúteos, escápulas e cabeça no estofado, com os pés firmes no chão e arco lombar natural (sem tirar o quadril do banco).",
      "Posição da barra e pegada: Segure a barra em pegada pronada pouco além da largura dos ombros (antebraços verticais no ponto baixo), polegares envolvendo a barra e punhos alinhados e firmes — sem dobrar para trás.",
      "Retirada e trajetória: Retire a barra estendendo os cotovelos até posicioná-la exatamente sobre a linha do peitoral médio/ombros. Mantenha os cotovelos a aproximadamente 45° do tronco.",
      "Execução e retorno controlado: Desça a barra em controle (2–3 s) até tocar levemente a região inferior do esterno/linha dos mamilos. Empurre para cima e levemente para trás rumo ao ponto inicial sem perder a retração escapular.",
      "Cuidados técnicos: Não quique a barra no peito, não abra os cotovelos em 90° ('T') e evite travar violentamente os cotovelos no topo. Inspire na descida e expire na subida.",
    ],
  },
  {
    id: "cmxo57jay000ijgohd9uxhb5i",
    namePt: "Supino Inclinado com Halteres",
    tips: "Banco em 30°–35° enfatiza a porção clavicular do peitoral; evite bater os halteres no topo para manter tensão constante.",
    steps: [
      "Ajuste do banco e posição inicial: Regule o encosto em 30° a 35° (inclinação excessiva transfere demais o foco para os ombros). Sente-se apoiando cabeça, escápulas retraídas e glúteos no banco, com pés totalmente plantados no chão.",
      "Posição dos halteres e pegada: Posicione os halteres acima das coxas e use os joelhos para elevá-los até a lateral do peitoral superior (abaixo da linha da clavícula). Pegada pronada firme com punhos neutros.",
      "Alinhamento dos braços: Mantenha os cotovelos no plano escapular (cerca de 45° a 55° em relação ao tronco) e os antebraços rigorosamente verticais durante todo o movimento.",
      "Execução e retorno controlado: Empurre os halteres para cima em arco levemente convergente até quase estender os cotovelos acima da linha clavicular, sem chocá-los. Desça em 2–3 s alongando o peitoral com controle.",
      "Cuidados técnicos: Não tire o quadril do banco, não hiperestenda os punhos e evite encolher os ombros em direção às orelhas durante a subida.",
    ],
  },
  {
    id: "cmxo57jb8000kjgoh2wmkx5r8",
    namePt: "Crucifixo na Polia Cruzada",
    tips: "Mantenha leve flexão fixa nos cotovelos durante todo o arco e o tronco estável sem balançar a lombar.",
    steps: [
      "Ajuste das polias: Regule ambas as polias na posição alta (acima da cabeça) e conecte pegadores individuais tipo D.",
      "Posição inicial e base: Segure os pegadores, dê um passo à frente em base alternada (um pé na frente, outro atrás para estabilidade), incline o tronco levemente (~15°–20°) e mantenha o abdômen contraído.",
      "Posição dos braços e pegada: Inicie com os braços abertos no alinhamento dos cabos, palmas voltadas para frente/baixo e leve semiflexão fixa de ~20° nos cotovelos.",
      "Execução e retorno controlado: Aproxime as mãos em arco semicircular amplo à frente do esterno inferior/umbigo, mantendo a inclinação fixa dos cotovelos. Retorne lentamente até sentir leve alongamento no peitoral sem deixar as pilhas baterem.",
      "Cuidados técnicos: Não transforme o movimento em empurrada (não flexione e estenda os cotovelos) e não use o tronco para impulsionar a carga.",
    ],
  },
  {
    id: "cmxo57jdw0016jgohcxm43on6",
    namePt: "Tríceps Corda na Polia",
    tips: "Mantenha os cotovelos imóveis ao lado das costelas; apenas os antebraços devem se mover.",
    steps: [
      "Ajuste da polia e pegada: Posicione a polia no ponto mais alto com acessório de corda. Segure firme em pegada neutra (palmas voltadas uma para a outra) próximo às pontas/borrachas da corda.",
      "Posição inicial: Dê um pequeno passo para trás, flexione levemente os joelhos e incline o tronco ~10°–15° à frente mantendo coluna neutra e ombros deprimidos.",
      "Posição dos cotovelos: Fixe os cotovelos junto à lateral das costelas, com os antebraços apontando levemente para cima (flexão inicial pouco acima de 90°).",
      "Execução e retorno controlado: Estenda completamente os cotovelos levando a corda para baixo e afastando discretamente as pontas para fora ao final da extensão. Retorne devagar até ~90° mantendo tensão contínua no cabo.",
      "Cuidados técnicos: Não deixe os cotovelos viajarem para frente ou para os lados e não balance o tronco para compensar carga excessiva.",
    ],
  },
  {
    id: "cmxo57jbi000mjgoh2rytxiwu",
    namePt: "Puxada Frontal Aberta na Polia",
    tips: "Inicie cada repetição deprimindo as escápulas antes de puxar com os braços.",
    steps: [
      "Ajuste e posição inicial: Regule o apoio de coxas para prender firmemente as pernas sem folga. Sente-se com peito aberto, abdômen ativado e coluna neutra.",
      "Posição da barra e pegada: Segure a barra longa com pegada pronada aberta (pouco além da largura dos ombros), envolvendo a barra com firmeza e mantendo os punhos neutros.",
      "Início do movimento: Antes de dobrar os cotovelos, puxe os ombros para baixo e para trás (depressão escapular) e incline discretamente o tronco (~10°–15°).",
      "Execução e retorno controlado: Puxe a barra em linha diagonal até a parte superior do peitoral/clavícula, direcionando os cotovelos para baixo e para os lados. Suba em controle até estender os braços alongando o latíssimo.",
      "Cuidados técnicos: Nunca puxe a barra atrás da nuca e evite jogar o tronco para trás usando impulso da lombar.",
    ],
  },
  {
    id: "cmxo57jbt000ojgohhrn0dnem",
    namePt: "Remada Curvada com Barra",
    tips: "Preserve o ângulo do tronco (~40°–45°) e mantenha a barra próxima às pernas durante toda a execução.",
    steps: [
      "Posição inicial e hip hinge: Em pé com os pés na largura do quadril, flexione levemente os joelhos (~20°–25°) e projete o quadril para trás inclinando o tronco a ~40°–45° com coluna neutra rígida.",
      "Posição da barra e pegada: Segure a barra em pegada pronada pouco além da largura dos ombros, braços estendidos abaixo dos ombros e barra alinhada à frente das canelas.",
      "Ativação e postura: Ative o core (bracing), mantenha o olhar neutro diagonalmente para o chão (cervical alinhada à coluna) e ombros afastados das orelhas.",
      "Execução e retorno controlado: Puxe a barra rente às pernas em direção ao abdômen inferior/umbigo, levando os cotovelos próximos ao tronco e retraindo fortemente as escápulas. Desça em controle até estender os braços.",
      "Cuidados técnicos: Não arredonde a lombar e não eleve o tronco para dar impulso à barra. Reduza a carga se perder o alinhamento.",
    ],
  },
  {
    id: "cmxo57jc1000qjgohwck4zhep",
    namePt: "Remada Baixa com Triângulo",
    tips: "Concentre o movimento nas escápulas e mantenha o tronco vertical e firme.",
    steps: [
      "Ajuste e posição inicial: Apoie os pés na plataforma mantendo os joelhos semiflexionados. Sente-se com coluna ereta, peito aberto e pelve estável.",
      "Posição do pegador e pegada: Segure o triângulo (V-bar) em pegada neutra (palmas voltadas uma para a outra) deixando os braços estenderem à frente sem arredondar a lombar.",
      "Trajetória da puxada: Inicie retraindo as escápulas e puxe o triângulo em linha reta em direção ao umbigo/abdômen inferior, com os cotovelos passando rente às costelas.",
      "Execução e retorno controlado: Segure 1 segundo na contração máxima espremendo o meio das costas. Retorne devagar à posição inicial estendendo os braços com controle total do cabo.",
      "Cuidados técnicos: Evite o movimento de 'gangorra' (inclinar muito para frente e para trás) com a lombar e não eleve os ombros.",
    ],
  },
  {
    id: "cmxo57jdp0014jgohud2bonxh",
    namePt: "Rosca Direta com Barra",
    tips: "Mantenha os cotovelos ancorados ao lado do tronco e evite balançar o quadril.",
    steps: [
      "Posição inicial: Fique em pé com os pés na largura dos ombros, joelhos levemente soltos, abdômen contraído e peito erguido.",
      "Posição da barra e pegada: Segure a barra reta (ou W) em pegada supinada (palmas para cima) na largura dos ombros, mantendo os punhos alinhados aos antebraços.",
      "Alinhamento dos cotovelos: Apoie visualmente os cotovelos colados à lateral do tronco, sem deixá-los avançar ou abrir durante a subida.",
      "Execução e retorno controlado: Flexione os cotovelos elevando a barra em arco até a contração máxima dos bíceps (~altura dos ombros/peitoral superior). Desça em 2–3 s até estender quase totalmente os braços.",
      "Cuidados técnicos: Não jogue a lombar para trás para iniciar a subida e não deixe os punhos quebrarem sob a carga.",
    ],
  },
  {
    id: "cmxo57jca000sjgoh36cs1vq0",
    namePt: "Agachamento Livre com Barra",
    tips: "Apoie a barra sobre o trapézio (nunca no pescoço) e empurre os joelhos alinhados às pontas dos pés.",
    steps: [
      "Ajuste do rack e posição da barra: Posicione a barra no rack na altura do peitoral superior. Entre sob a barra e apoie-a firmemente sobre a musculatura do trapézio superior/ombros — nunca sobre as vértebras cervicais.",
      "Pegada e retirada: Segure a barra o mais próximo confortável dos ombros mantendo punhos firmes e cotovelos alinhados sob a barra. Retire estendendo as pernas, dê 2 passos controlados para trás e estabilize.",
      "Base inicial: Pés próximos à largura dos ombros (ou ligeiramente mais abertos conforme mobilidade), pontas levemente giradas para fora (~15°–30°), core travado (bracing).",
      "Execução e retorno controlado: Desça empurrando quadril para trás e joelhos para fora na direção das pontas dos pés até pelo menos o paralelo (ou amplitude segura sem perder a curvatura lombar). Suba empurrando o chão pelo pé inteiro.",
      "Cuidados técnicos: Não deixe os joelhos colapsarem para dentro (valgo), não tire os calcanhares do chão e mantenha sempre o olhar neutro à frente.",
    ],
  },
  {
    id: "cmxo57jck000ujgohvyv53rei",
    namePt: "Leg Press 45°",
    tips: "Mantenha lombar e glúteos colados no encosto durante toda a descida e nunca trave os joelhos no topo.",
    steps: [
      "Ajuste e posição inicial: Sente-se apoiando totalmente cabeça, coluna e quadril no encosto (sem espaço na região lombar). Segure firme nas manoplas laterais para estabilizar a pelve.",
      "Posição dos pés na plataforma: Posicione os pés no centro da plataforma na largura dos ombros, pontas levemente abertas (~15°). (Pés mais baixos enfatizam quadríceps; mais altos, glúteos/posteriores).",
      "Destravamento seguro: Empurre levemente a plataforma, destrave as travas laterais de segurança mantendo os joelhos em leve semiflexão.",
      "Execução e retorno controlado: Desça em controle até os joelhos atingirem ~90° (ou o limite em que o quadril permanece 100% encostado no banco). Empurre usando toda a planta do pé sem hiperestender os joelhos.",
      "Cuidados técnicos: Nunca deixe o cóccix/quadril descolar do encosto no final da descida e nunca apoie as mãos nos joelhos para ajudar.",
    ],
  },
  {
    id: "cmxo57jcu000wjgohuukdlkyn",
    namePt: "Cadeira Extensora",
    tips: "Alinhe o eixo do joelho ao pivô lateral da máquina e segure as manoplas para fixar o quadril.",
    steps: [
      "Ajuste do encosto e eixo: Regule o encosto para que a parte posterior dos joelhos encoste na borda do assento e o eixo articular dos joelhos fique alinhado ao eixo giratório (pivô) da máquina.",
      "Posição do rolo: Ajuste o rolo acolchoado para descansar logo acima dos tornozelos (sobre a porção inferior da canela), permitindo dorsiflexão confortável.",
      "Posição inicial: Segure firme nas manoplas laterais puxando o quadril para baixo contra o assento; mantenha costas apoiadas.",
      "Execução e retorno controlado: Estenda os joelhos com controle até a extensão completa e segure 1 segundo na contração máxima do quadríceps. Retorne devagar sem deixar as placas baterem.",
      "Cuidados técnicos: Não chute o rolo com impulso e evite desencostar os glúteos do banco durante a subida.",
    ],
  },
  {
    id: "cmxo57jd3000yjgohwc90l3kv",
    namePt: "Mesa Flexora",
    tips: "Pressione a pelve contra o banco durante toda a repetição para isolar os isquiotibiais.",
    steps: [
      "Ajuste e posição inicial: Deite de bruços no aparelho com os joelhos posicionados logo além da borda do estofado (alinhados ao eixo da máquina). Segure as manoplas frontais.",
      "Posição do rolo: Regule o rolo acolchoado para apoiar na região distal da panturrilha, logo acima do tendão de Aquiles (nunca sobre os pés ou muito alto nas panturrilhas).",
      "Estabilização pélvica: Mantenha o pescoço neutro olhando para o suporte/chão e pressione firmemente o quadril/pelve contra o estofado.",
      "Execução e retorno controlado: Flexione os joelhos trazendo o rolo em direção aos glúteos em arco controlado. Retorne lentamente (2–3 s) quase estendendo as pernas sem soltar o peso na torre.",
      "Cuidados técnicos: Não levante o quadril do banco ao puxar a carga e evite arquear a lombar ou tensionar a cervical.",
    ],
  },
  {
    id: "cmxo57jdb0010jgoh2oed8qsm",
    namePt: "Desenvolvimento com Halteres",
    tips: "Trabalhe no plano escapular (cotovelos levemente à frente) para proteger os ombros.",
    steps: [
      "Ajuste do banco: Regule o encosto em posição quase vertical (~80°–85°). Sente-se apoiando totalmente coluna, escápulas e glúteos, com pés firmes no chão.",
      "Posição dos halteres e pegada: Leve os halteres até a altura das orelhas/clavícula com pegada pronada firme e punhos neutros alinhados aos cotovelos.",
      "Plano de movimento: Mantenha os cotovelos apontados discretamente para frente (~30°–45° à frente da linha lateral do tronco — plano escapular).",
      "Execução e retorno controlado: Empurre os halteres para cima em linha quase vertical até próximo da extensão completa sem batê-los no topo. Desça em controle até a altura do queixo/orelhas.",
      "Cuidados técnicos: Evite arquear excessivamente a lombar para transformar o movimento em supino inclinado e não projete a cabeça para frente.",
    ],
  },
  {
    id: "cmxo57jdi0012jgohknvwm80r",
    namePt: "Elevação Lateral com Halteres",
    tips: "Conduza a subida pelos cotovelos até a linha dos ombros sem encolher o trapézio.",
    steps: [
      "Posição inicial: Fique em pé com pés na largura do quadril, abdômen ativado e tronco levemente inclinado (~5°–10°) à frente.",
      "Posição dos halteres e pegada: Segure os halteres em pegada neutra ao lado/ligeiramente à frente das coxas, com ombros relaxados e para baixo.",
      "Ângulo dos cotovelos: Mantenha uma leve semiflexão fixa (~15°–20°) nos cotovelos durante todo o trajeto.",
      "Execução e retorno controlado: Eleve os braços lateralmente no plano escapular (~20°–30° à frente do corpo) até a altura dos ombros. Desça em 2–3 s mantendo tensão antes de tocar as coxas.",
      "Cuidados técnicos: Não gire o polegar para baixo em excesso, não encolha o pescoço/trapézio e evite balançar o quadril para roubar impulso.",
    ],
  },
  {
    id: "cmxo57je50018jgohzrecw8me",
    namePt: "Prancha Abdominal Isométrica",
    tips: "Sustente linha reta cabeça–ombro–quadril–tornozelo contraindo abdômen e glúteos.",
    steps: [
      "Apoio dos braços: Sobre um colchonete, posicione os antebraços paralelos no chão com os cotovelos a 90° exatamente abaixo da linha dos ombros.",
      "Posição das pernas e pés: Estenda as pernas apoiando apenas as pontas dos pés (antepé), mantendo os pés juntos ou na largura do quadril para maior estabilidade.",
      "Alinhamento corporal: Forme uma linha reta contínua da cabeça aos calcanhares. Olhe para o espaço entre as mãos preservando a cervical neutra.",
      "Execução isométrica: Contraia firmemente glúteos, quadríceps e abdômen com leve retroversão pélvica ('encaixar o quadril'), respirando de forma controlada pelo diafragma.",
      "Cuidados técnicos: Interrompa ou ajuste assim que a lombar começar a ceder (arquear para baixo) ou o quadril subir em excesso.",
    ],
  },
  {
    id: "cmxo5u1cv0003igoh7fos22kv",
    namePt: "45° Lateral bend",
    tips: "Execute a inclinação apenas no plano lateral, sem girar o tronco nem compensar com o pescoço.",
    steps: [
      "Posição inicial: Em pé (ou lateralmente no banco romano 45°), pés firmes na largura dos ombros, coluna ereta e core ativado.",
      "Posição das mãos/carga: Mantenha os braços estendidos ao lado do corpo (ou com halter/anilhas conforme prescrito), ombros nivelados e relaxados.",
      "Execução lateral: Incline o tronco lateralmente de forma controlada levando a mão em direção ao joelho, sentindo o alongamento no lado oposto.",
      "Retorno controlado: Faça uma pausa breve no ponto inferior e retorne à posição vertical contraindo os oblíquos, sem inclinar para frente ou para trás.",
      "Cuidados técnicos: Evite rodar o tronco, não flexione o pescoço lateralmente e complete todas as repetições de um lado antes de alternar (ou alterne conforme prescrição).",
    ],
  },
  {
    id: "cmxo5u88d01ewigohtuo9soaq",
    namePt: "Windmill com Kettlebell",
    tips: "Mantenha o braço do kettlebell travado verticalmente e o olhar fixo na carga durante todo o movimento.",
    steps: [
      "Posição inicial e carga: Com os pés afastados pouco além da largura dos ombros, posicione um kettlebell acima da cabeça com o braço totalmente estendido, punho neutro e escápula encaixada.",
      "Posição dos pés: Gire o pé oposto ao braço elevado em cerca de 45° para fora, mantendo o pé do lado da carga apontado à frente.",
      "Articulação do quadril: Projete o quadril para o lado do braço elevado enquanto mantém o olhar fixo no kettlebell acima da cabeça.",
      "Execução e retorno controlado: Desça o tronco lateralmente deslizando a mão livre pela face interna da perna até a amplitude confortável mantendo o braço superior perfeitamente vertical. Retorne empurrando o pé no chão e ativando oblíquos e glúteos.",
      "Cuidados técnicos: Nunca perca o contato visual com o kettlebell, evite dobrar o cotovelo superior e reduza a carga caso a lombar perca controle.",
    ],
  },
];

async function main() {
  let exercisesUpdated = 0;
  let openSessionsUpdated = 0;

  for (const item of DETAILED_INSTRUCTIONS) {
    const existing = await db.exercise.findUnique({
      where: { id: item.id },
      select: { id: true },
    });
    if (!existing) {
      console.warn(`Exercise not found: ${item.id} (${item.namePt})`);
      continue;
    }

    await db.exercise.update({
      where: { id: item.id },
      data: {
        instructionStepsPt: item.steps,
        instructions: item.steps.join(" "),
        tips: item.tips,
      },
    });
    exercisesUpdated += 1;

    const updatedSessions = await db.exerciseSession.updateMany({
      where: {
        exerciseId: item.id,
        session: {
          status: { in: ["IN_PROGRESS", "PAUSED"] },
        },
      },
      data: {
        instructionsSnapshot: item.steps as unknown as Prisma.InputJsonValue,
      },
    });
    openSessionsUpdated += updatedSessions.count;
  }

  console.log(
    JSON.stringify({
      ok: true,
      exercisesUpdated,
      openSessionsUpdated,
    }),
  );
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
