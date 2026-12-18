export type FrameKey = "f1" | "f2" | "f3";

export type BatchId = "lote02-restante" | "lote03";

export interface VisualFrameSpec {
  key: FrameKey;
  label: string;
  prompt: string;
  existingApprovedFile?: string;
}

export interface VisualExerciseSpec {
  slug: string;
  exerciseId: string;
  namePt: string;
  nameEn: string;
  primaryMuscles: string;
  equipment: string;
  cameraAngle: string;
  referenceUrls: string[];
  summaryPrompt: string;
  defaultFrames?: FrameKey[];
  delaysMs?: [number, number, number, number];
  frames: VisualFrameSpec[];
}

export interface VisualBatchSpec {
  id: BatchId;
  title: string;
  exercises: VisualExerciseSpec[];
}

const CANONICAL_STYLE_LOCK =
  "Exact same adult athletic male 3D anatomical figure as the reference character anchor: smooth matte light-gray muscle anatomy, 100% opaque solid dark charcoal shorts (zero transparency), smooth neutral matte light-gray calves/forearms, neutral matte dark-gray athletic shoes, pure seamless #FFFFFF studio background, even soft studio lighting, light floor shadow only, zero text, zero numbers, zero logos, zero brand marks, 1:1 square aspect ratio.";

const FRAME_CAMERA_LOCK =
  "Keep 100% identical camera angle, focal length, scale, lighting, seamless #FFFFFF background, and unbranded matte dark-gray equipment geometry as Frame 1 (F1).";

export const BATCHES: Record<BatchId, VisualBatchSpec> = {
  "lote02-restante": {
    id: "lote02-restante",
    title: "Lote 02 Restante",
    exercises: [
      {
        slug: "cadeira-extensora",
        exerciseId: "cmxo57jcu000wjgohuukdlkyn",
        namePt: "Cadeira Extensora",
        nameEn: "Leg Extension Machine",
        primaryMuscles: "Quadríceps femoral",
        equipment: "Máquina articulada com torre de pesos",
        cameraAngle: "3/4 frontal-lateral",
        defaultFrames: ["f2", "f3"],
        referenceUrls: [
          "https://www.youtube.com/watch?v=ljO4jkwv8wQ",
          "https://www.youtube.com/watch?v=el3oHblB5DM",
        ],
        summaryPrompt:
          "3/4 front-side commercial leg extension machine, lower shin roller above ankles, rotary knee cam, side weight stack rising cleanly F1->F2->F3 without extra cam struts; crimson red quadriceps.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (~90° flexão de joelho)",
            existingApprovedFile:
              "C:\\Users\\vitor\\.gemini\\antigravity\\brain\\d9f0f667-3696-4c5d-9266-59f62ab0b767\\lote02_legext_f1_inicio_1797545632438.jpg",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START POSITION — ~90° knee flexion): seated upright at commercial matte dark-gray selectorized leg extension machine matching reference videos. Backrest supporting spine, hands gripping side handles beside hips, knees aligned with knee-level rotary cam axis, single clean lever arm hanging straight down vertically with cylindrical black shin roller resting cleanly on lower front shins just above the ankles (NOT on feet). Circular cam + taut cable connected to side weight-stack tower with all plates seated at the bottom. Highlight strictly the bilateral quadriceps femoris in crimson red. 3/4 front-side studio view.`,
          },
          {
            key: "f2",
            label: "Posição intermediária (~45° / ~135° internos)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MIDWAY UP CONCENTRIC POSITION — ~45° below horizontal / ~135° internal knee angle): thighs remain completely stationary flat on seat, torso and hands remain locked on handles, quadriceps in crimson red. Lower legs swing forward and upward halfway to ~135° internal angle. CRITICAL MECHANICAL CONSTRAINT: from the center hub of the circular rotary cam, ONLY ONE clean straight lever arm pivots downward and forward to hold the cylindrical shin roller against the lower front shins above the ankles — strictly NO extra diagonal bar or strut sticking out toward 2 o'clock / toward the thighs. Inside the left weight-stack tower, the top 6-8 selected plates lift cleanly ~1/4 up the twin chrome guide rods above the stationary base plates.`,
          },
          {
            key: "f3",
            label: "Posição final (~0-5° extensão completa horizontal)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK FULL EXTENSION — ~175-180° horizontal legs): thighs stay stationary flat on seat, torso and hands locked on handles, intense crimson-red quadriceps. Both lower legs are fully extended nearly horizontally in line with the thighs, ankles slightly dorsiflexed. CRITICAL MECHANICAL CONSTRAINT: ONLY ONE single clean rigid lever arm extends horizontally/forward from the central rotary cam hub straight out to the cylindrical shin roller pressed against the front of the lower shins above the ankles — strictly NO V-shaped double bar and NO extra strut pointing backward/upward toward 2 o'clock. Inside the weight-stack tower behind, the top 6-8 selected plates are elevated halfway up the twin chrome guide rods clearly separated above the base stack.`,
          },
        ],
      },
      {
        slug: "remada-baixa-triangulo",
        exerciseId: "cmxo57jc1000qjgohwck4zhep",
        namePt: "Remada Baixa com Triângulo",
        nameEn: "Seated Cable Row",
        primaryMuscles: "Latíssimo do dorso, romboides, trapézio médio",
        equipment: "Polia baixa com banco horizontal e puxador triângulo V-bar",
        cameraAngle: "3/4 posterolateral",
        referenceUrls: [
          "https://www.youtube.com/watch?v=xQNrFHEMhI4",
          "https://www.youtube.com/watch?v=EHHKXwVcAoM",
        ],
        summaryPrompt:
          "3/4 posterolateral seated low cable row machine with narrow flat bench, angled footplates, horizontal cable with V-bar neutral triangle grip, neutral erect spine, latissimus dorsi/rhomboids/mid-trapezius in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (alongamento escapular à frente)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START POSITION — forward reach/scapular stretch): 3/4 rear-side studio view showing full length of a commercial matte dark-gray seated low-row cable machine (narrow flat padded horizontal bench connected to twin angled steel footplates and tall vertical weight-stack tower). Figure seated upright (~85-90° hip angle) with neutral lumbar spine, chest up, feet planted flat on angled footplates with slight ~155° soft knee bend, holding a chrome closed triangle V-bar attachment attached via carabiner and horizontal taut cable to the low pulley. Arms extended straight forward (~165-170° elbows) with controlled scapular protraction (NO lumbar rounding); weight stack plates resting just slightly suspended near bottom. Highlight strictly the bilateral latissimus dorsi, teres major, rhomboids, and mid/lower trapezius in crimson red.`,
          },
          {
            key: "f2",
            label: "Posição intermediária (meio da puxada horizontal)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MID-PULL POSITION — elbows passing ~95-105° alongside ribs): legs, feet on angled footplates, hips on bench, and erect neutral spine remain completely stationary (no excessive torso swinging). Hands keep neutral symmetrical grip pulling the chrome V-bar horizontally along a straight line toward the navel; elbows tuck close to sides of torso at ~95-105° flexion; scapulae begin retracting; bilateral latissimus dorsi, rhomboids, and mid-trapezius in crimson red. Inside the vertical tower, the selected top weight plates rise ~1/4 up the twin chrome guide rods.`,
          },
          {
            key: "f3",
            label: "Posição final (pico de contração no abdome superior)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK CONTRACTION — V-bar at upper abdomen/lower sternum): legs, feet on footplates, and erect neutral spine stay stable without leaning far back. Arms pulled back cleanly so elbows flex to ~55-65° slightly behind the torso line, shoulders depressed away from ears, scapulae tightly retracted/adducted, chrome V-bar positioned just in front of upper abdomen/lower chest with horizontal taut cable. Intense crimson red highlight on latissimus dorsi, rhomboids, and mid/lower trapezius. Selected weight stack plates elevated ~1/2 up the chrome guide rods above base plates.`,
          },
        ],
      },
      {
        slug: "desenvolvimento-halteres",
        exerciseId: "cmxo57jdb0010jgoh2oed8qsm",
        namePt: "Desenvolvimento com Halteres",
        nameEn: "Seated Dumbbell Shoulder Press",
        primaryMuscles: "Deltoide anterior e lateral",
        equipment: "Banco regulável (~80°) e par de halteres hexagonais",
        cameraAngle: "3/4 frontal-lateral",
        referenceUrls: [
          "https://www.youtube.com/watch?v=guW_ENwLOMI",
          "https://www.youtube.com/watch?v=rH-ns_GJM3U",
        ],
        summaryPrompt:
          "3/4 front-side seated overhead dumbbell shoulder press on ~80 deg adjustable bench with planted feet, black hex dumbbells pressed in scapular plane, anterior and lateral deltoids in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (halteres na altura das orelhas)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START POSITION — bottom at ear/shoulder height): 3/4 front-side studio view seated on a heavy unbranded matte dark-gray adjustable utility bench with backrest set high at ~80 degrees. Glutes back against seat corner, shoulder blades and mid-back pressed into backrest with controlled neutral lumbar spine (no excessive lower-back arch), feet planted flat and wide on floor with ~90° knees. Holding two matching matte black hexagonal dumbbells with closed pronated grip (thumbs wrapped), wrists neutral directly over strictly vertical forearms, elbows bent ~80-90° angled ~25-30° forward in the natural scapular plane (NOT flared straight out 180°). Highlight strictly the bilateral anterior and lateral deltoids in crimson red.`,
          },
          {
            key: "f2",
            label: "Posição intermediária (metade da subida convergente)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MID-PRESS POSITION — ~125-135° elbow extension): feet, knees, pelvis, and torso against the ~80° backrest remain completely frozen. Both dumbbells press simultaneously upward along a slightly convergent vertical arc above shoulder height, elbows extending to ~125-135° in the scapular plane, wrists neutral over vertical forearms. Bilateral anterior and lateral deltoids highlighted in crimson red.`,
          },
          {
            key: "f3",
            label: "Posição final (extensão acima da cabeça sem bater halteres)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK TOP EXTENSION — ~170° elbow extension overhead): torso, pelvis, and lower back remain anchored to the ~80° backrest (no lumbar hyperextension), feet planted flat on floor. Arms extended smoothly overhead (~170° elbows, slight soft lockout) with dumbbells aligned vertically over shoulders/ears and slightly separated near top without clanking together. Intense crimson-red highlight on bilateral anterior and lateral deltoids.`,
          },
        ],
      },
    ],
  },

  lote03: {
    id: "lote03",
    title: "Lote 03",
    exercises: [
      {
        slug: "supino-inclinado-halteres",
        exerciseId: "cmxo57jay000ijgohd9uxhb5i",
        namePt: "Supino Inclinado com Halteres",
        nameEn: "Incline Dumbbell Bench Press",
        primaryMuscles: "Peitoral maior (feixe clavicular/superior)",
        equipment: "Banco inclinado (~30–35°) e par de halteres hexagonais",
        cameraAngle: "3/4 frontal-lateral",
        referenceUrls: [
          "https://www.youtube.com/watch?v=IP4oeKh1Sd4",
          "https://www.youtube.com/watch?v=Ky_JXqloq0w",
        ],
        summaryPrompt:
          "3/4 front-side incline dumbbell bench press on ~30-35 deg bench, retracted/depressed scapulae, vertical forearms in ~45 deg scapular tuck, black hex dumbbells, clavicular pectoralis major in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (descida controlada no peitoral superior)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START/BOTTOM POSITION — stretched at upper chest): 3/4 front-side elevated studio view on an unbranded matte dark-gray adjustable incline bench set at ~30-35 degrees. Shoulders retracted/depressed onto pad, chest up, glutes anchored, legs astride bench with feet planted flat on floor (~90° knees). Holding two matching unbranded black hex dumbbells angled slightly diagonally (~35°) beside upper chest/clavicle line; elbows flexed ~85° tucked ~45-55° from torso (NOT flared 90° T-shape); forearms strictly vertical perpendicular to the floor under wrists. Highlight strictly the bilateral clavicular/upper and sternal pectoralis major in crimson red.`,
          },
          {
            key: "f2",
            label: "Posição intermediária (subida convergente ~130°)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MID-PRESS POSITION — ~125-135° elbows): bench, feet, pelvis, and retracted shoulders stay 100% locked. Both black hex dumbbells press upward in a smooth slightly convergent arc above upper chest line, forearms vertical, neutral stacked wrists, pectoralis major in crimson red.`,
          },
          {
            key: "f3",
            label: "Posição final (topo acima do peitoral clavicular)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK TOP LOCKOUT — ~170° elbows): upper back/shoulders stay pinned down to the ~30-35° bench, feet planted on floor. Arms extended smoothly (~170° slight soft bend) directly above the clavicle/upper chest with the two black hex dumbbells close together without colliding. Intense crimson red highlight on bilateral pectoralis major (especially upper clavicular fibers).`,
          },
        ],
      },
      {
        slug: "crucifixo-polia-cruzada",
        exerciseId: "cmxo57jb8000kjgoh2wmkx5r8",
        namePt: "Crucifixo na Polia Cruzada",
        nameEn: "Cable Crossover Fly",
        primaryMuscles: "Peitoral maior (fibras esternais e inferiores)",
        equipment: "Polia cruzada dupla (ajuste alto) com pegadores D-handle",
        cameraAngle: "3/4 frontal-lateral",
        referenceUrls: [
          "https://www.youtube.com/watch?v=8Um35Es-ROE",
          "https://www.youtube.com/watch?v=pdMWt71MPlw",
        ],
        summaryPrompt:
          "3/4 front-side dual-tower high-to-low cable crossover fly with staggered athletic stance, ~20 deg forward torso lean, fixed ~20 deg elbow bend, D-handles converging at lower chest, pectoralis major in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (abertura ampla com cabos altos)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START POSITION — wide chest stretch): 3/4 front-side wide studio view showing a commercial unbranded matte dark-gray dual-column cable crossover machine with both pulleys set in the HIGH position above head level and symmetrical weight stacks low at the base. Figure standing one step forward of the centerline in a staggered athletic stance (one foot forward ~20° knee bend, rear foot back on ball of foot), torso leaned ~20° forward with neutral spine and proud chest. Arms opened wide outward/slightly back aligned with the high cables, maintaining a fixed ~20° slight elbow bend holding D-handles symmetrically; taut black cables running smoothly from top pulleys to D-handles. Highlight strictly bilateral pectoralis major in crimson red.`,
          },
          {
            key: "f2",
            label: "Posição intermediária (arco semicircular convergente)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MID-FLY CONVERGENCE): dual cable tower, staggered foot stance, and ~20° forward torso lean remain frozen. Both arms sweep downward and forward together in a wide hug arc keeping the exact same ~20° fixed elbow angle (no pressing/bending elbows), forearms aligned cleanly with cable traction lines. Bilateral pectoralis major highlighted in crimson red; both weight stacks inside the side columns rise ~1/4 up chrome rods.`,
          },
          {
            key: "f3",
            label: "Posição final (encontro das mãos à frente do peitoral inferior)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK CONTRACTION — D-handles meeting in front of lower sternum/navel line): staggered stance and ~20° forward torso lean stay frozen. Both hands/D-handles meet neatly in front of lower chest/upper abdomen with fixed ~15-20° elbow bend and wrists neutral; taut cables aligned from high pulleys cleanly to handles. Intense crimson red highlight on bilateral pectoralis major; weight stacks lifted ~1/2 up both columns.`,
          },
        ],
      },
      {
        slug: "remada-curvada-barra",
        exerciseId: "cmxo57jbt000ojgohhrn0dnem",
        namePt: "Remada Curvada com Barra",
        nameEn: "Bent-Over Barbell Row",
        primaryMuscles: "Latíssimo do dorso, romboides, trapézio médio/inferior",
        equipment: "Barra olímpica reta com anilhas",
        cameraAngle: "3/4 lateral-posterior (ou perfil 3/4)",
        referenceUrls: [
          "https://www.youtube.com/watch?v=FWJR5Ve8bnQ",
          "https://www.youtube.com/watch?v=VJHBEy2duVc",
        ],
        summaryPrompt:
          "3/4 side-rear free-weight bent-over barbell row with ~40 deg hip-hinge torso, flat neutral spine, ~25 deg soft knees, pronated grip pulling straight barbell to lower abdomen, lats/rhomboids/mid-traps in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (braços estendidos abaixo dos ombros)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START POSITION — bottom hang stretch): 3/4 rear-side full-body studio view. Standing feet shoulder-width apart flat on floor, knees softly bent (~25°), hips hinged back cleanly holding torso steady at ~40° above horizontal with completely flat neutral lumbar/thoracic spine and neutral head gazing toward floor ahead. Holding an unbranded matte dark-gray/steel straight Olympic barbell with matte dark-gray weight plates via closed pronated grip slightly wider than shoulders. Arms hanging vertically straight down (~175° elbows) with bar suspended cleanly in front of mid-shins, scapulae lightly protracted. Highlight strictly bilateral latissimus dorsi, rhomboids, teres major, and mid/lower trapezius in crimson red.`,
          },
          {
            key: "f2",
            label: "Posição intermediária (puxada diagonal em direção ao umbigo)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MID-PULL POSITION — ~110-120° elbows): feet, ~25° knees, hip-hinge angle (~40°), and flat neutral spine stay 100% locked (zero torso bobbing). Barbell pulled diagonally upward toward lower abdomen/navel with elbows tracking close to sides of torso (~35° flare) and wrists neutral. Bilateral lats, rhomboids, and mid/lower trapezius in crimson red.`,
          },
          {
            key: "f3",
            label: "Posição final (barra próxima ao abdome inferior / escápulas aduzidas)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK CONTRACTION — bar touching lower abdomen/navel line): hip-hinge (~40°), flat neutral spine, knees (~25°), and planted feet stay completely locked. Barbell meets lower abdomen cleanly, elbows driven backward behind torso line (~85° flexion), shoulders depressed, scapulae tightly retracted/squeezed together. Intense crimson-red highlight on bilateral latissimus dorsi, rhomboids, and mid/lower trapezius.`,
          },
        ],
      },
      {
        slug: "mesa-flexora",
        exerciseId: "cmxo57jd3000yjgohwc90l3kv",
        namePt: "Mesa Flexora",
        nameEn: "Lying Leg Curl",
        primaryMuscles: "Isquiotibiais (bíceps femoral, semitendíneo, semimembranáceo)",
        equipment: "Máquina articulada Mesa Flexora (Prone Leg Curl)",
        cameraAngle: "3/4 lateral-posterior",
        referenceUrls: [
          "https://www.youtube.com/watch?v=vl5nUdE9mWM",
          "https://www.youtube.com/watch?v=KIoiwCfcTXM",
        ],
        summaryPrompt:
          "3/4 rear-side prone lying leg curl machine with angled inverted-V pelvic pad, knees just past pad edge aligned to cam pivot, ankle roller above Achilles tendon, hips glued down, hamstrings in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Posição inicial (pernas quase estendidas ~170°)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (START POSITION — ~170° near-extended knees): 3/4 rear-side studio view of an unbranded matte dark-gray commercial prone lying leg curl machine (inverted-V angled torso/pelvic pad, chest pad, front/lower side handles, knee-aligned cam pivot, swinging arm with black padded ankle roller, and side weight-stack tower with plates seated near bottom). Figure lying prone with hips/pelvis pressed down flat onto the angled pad peak, hands gripping the handles, knees aligned cleanly just past the lower edge of the thigh pad on the rotary pivot, cylindrical ankle roller resting neatly behind the distal lower calves just above the Achilles tendons/heels (NOT on heels/shoes), ankles neutral, legs ~170° nearly extended. Highlight strictly the bilateral posterior hamstrings in crimson red (calves/glutes neutral light-gray).`,
          },
          {
            key: "f2",
            label: "Posição intermediária (flexão de joelho ~110°)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (MID-CURL POSITION — ~110° knee angle): hips/pelvis stay pressed tightly down against the angled pad (strictly NO hip lift/butt rising), upper body and hands on handles stay frozen, thighs stationary on pad, hamstrings in crimson red. Both lower legs curl upward smoothly ~110° knee angle pushing the cylindrical roller along its circular arc above the Achilles tendons; selected weight stack plates in side tower lift ~1/4 up chrome rods.`,
          },
          {
            key: "f3",
            label: "Posição final (contração máxima ~50–60° sem elevar quadril)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK CONTRACTION — ~50-60° knee flexion toward glutes): pelvis and hips remain 100% glued to the inverted-V pad (zero lumbar arching or hip lifting), torso/hands stationary, intense crimson-red hamstrings. Lower legs curled smoothly up bringing heels toward glutes with ankle roller staying cleanly above Achilles tendons; selected weight stack plates lifted halfway up the side chrome rods above base plates.`,
          },
        ],
      },
      {
        slug: "prancha-abdominal-isometrica",
        exerciseId: "cmxo57je50018jgohzrecw8me",
        namePt: "Prancha Abdominal Isométrica",
        nameEn: "Forearm Plank",
        primaryMuscles: "Reto abdominal, transverso do abdome e oblíquos",
        equipment: "Peso corporal sobre colchonete neutro",
        cameraAngle: "Lateral pura (perfil) corpo inteiro",
        delaysMs: [750, 500, 750, 500],
        referenceUrls: [
          "https://www.youtube.com/watch?v=A2b2EmIg0dA",
          "https://www.youtube.com/watch?v=Wk5paY5G_Qg",
        ],
        summaryPrompt:
          "Clean side-profile full-body forearm plank on flat neutral dark-gray exercise mat, elbows 90 deg under shoulders, straight line head-to-heels with subtle posterior pelvic tilt bracing, rectus abdominis and obliques in crimson red.",
        frames: [
          {
            key: "f1",
            label: "Alinhamento inicial (montagem em linha neutra)",
            prompt:
              `${CANONICAL_STYLE_LOCK} Frame 1 (ISOMETRIC PLANK SETUP — straight neutral body alignment): clean pure side-profile full-body studio view ~25 cm above floor on a flat matte dark-gray rectangular exercise mat. Body held in forearm plank forming one continuous straight horizontal/slightly inclined line from crown of head through ears, shoulders, spine, pelvis, knees (~180° straight), down to heels. Forearms flat parallel on mat at shoulder width, elbows bent cleanly 90° directly vertically beneath shoulders, light scapular protraction, head neutral gazing down between forearms, weight balanced on balls of feet (~90° ankles). Highlight strictly rectus abdominis and lateral obliques in crimson red.`,
          },
          {
            key: "f2",
            label: "Transição de bracing e respiração controlada",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 2 (ISOMETRIC BRACING PHASE — subtle core engagement and controlled breathing): keep exact same side-profile alignment, forearms under shoulders, and balls of feet on mat. Show subtle active posterior pelvic tilt and firm abdominal/oblique tension with steady straight shoulder-hip-ankle line (zero hip sagging, zero hip piking, zero head dropping). Highlight rectus abdominis and obliques in vibrant crimson red.`,
          },
          {
            key: "f3",
            label: "Sustentação isométrica firme (platô sob tensão)",
            prompt:
              `${FRAME_CAMERA_LOCK} ${CANONICAL_STYLE_LOCK} Frame 3 (PEAK ISOMETRIC HOLD — locked 180° alignment under full core tension): exact same side-profile camera and mat position, shoulders stacked vertically above 90° elbows, scapulae slightly protracted pressing into mat, tight neutral pelvis, straight legs, and vibrant crimson-red highlight across rectus abdominis and obliques demonstrating sustained peak core bracing with zero anatomical distortion.`,
          },
        ],
      },
    ],
  },
};

export function validateBatchSpec(batch: VisualBatchSpec): void {
  if (!batch.exercises.length) {
    throw new Error(`Lote "${batch.id}" não possui exercícios cadastrados.`);
  }

  for (const exercise of batch.exercises) {
    if (!exercise.exerciseId.trim() || !exercise.slug.trim()) {
      throw new Error(
        `Exercício inválido no lote "${batch.id}": exerciseId e slug são obrigatórios.`,
      );
    }
    const validUrls = exercise.referenceUrls.filter((u) =>
      u.startsWith("https://www.youtube.com/"),
    );
    if (validUrls.length < 2) {
      throw new Error(
        `Regra da Seção 2 violada em "${exercise.namePt}" (${exercise.slug}): são obrigatórias pelo menos 2 URLs reais do YouTube verificadas antes da geração.`,
      );
    }
    if (exercise.frames.length !== 3) {
      throw new Error(
        `Exercício "${exercise.slug}" precisa definir exatamente 3 frames (f1, f2, f3).`,
      );
    }
    for (const frame of exercise.frames) {
      if (!frame.prompt.trim()) {
        throw new Error(
          `Prompt vazio para "${exercise.slug}" (${frame.key}).`,
        );
      }
    }
  }
}
