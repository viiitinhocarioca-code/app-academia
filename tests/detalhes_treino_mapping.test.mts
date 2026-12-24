import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateTotalPrescribedSets,
  resolveDetailHeroBackdrop,
  resolveExerciseCover,
} from "../src/components/student/treinos/detalhes-catalog";

describe("Detalhes do Treino — Mapeamento de catálogo, hero e séries", () => {
  it("mapeia os 33 exercícios verificados por ID estável", () => {
    const cases: Array<[string, string]> = [
      ["cmxo57ja7000gjgohcv2sp2wc", "supino-reto-barra"],
      ["cmxo57jay000ijgohd9uxhb5i", "supino-inclinado-halteres"],
      ["cmxo57jb8000kjgoh2wmkx5r8", "crucifixo-polia-cruzada"],
      ["cmxo57jdw0016jgohcxm43on6", "triceps-corda-polia"],
      ["cmxo57jbi000mjgoh2rytxiwu", "puxada-frontal-aberta"],
      ["cmxo57jbt000ojgohhrn0dnem", "remada-curvada-barra"],
      ["cmxo57jc1000qjgohwck4zhep", "remada-baixa-triangulo"],
      ["cmxo57jdp0014jgohud2bonxh", "rosca-direta-barra"],
      ["cmxo57jca000sjgoh36cs1vq0", "agachamento-livre-barra"],
      ["cmxo57jck000ujgohvyv53rei", "leg-press-45"],
      ["cmxo57jd3000yjgohwc90l3kv", "mesa-flexora"],
      ["cmxo57jdb0010jgoh2oed8qsm", "desenvolvimento-halteres"],
      ["cmxo5u1cv0003igoh7fos22kv", "flexao-lateral-45"],
      ["cmxo5u88d01ewigohtuo9soaq", "kettlebell-windmill"],
      ["cmxo57jcu000wjgohuukdlkyn", "cadeira-extensora"],
      ["cmxo57jdi0012jgohknvwm80r", "elevacao-lateral-halteres"],
      ["cmxo57je50018jgohzrecw8me", "prancha-abdominal"],
      ["cmxo5u29j0064igoh2mkmcz8u", "levantamento-terra-barra"],
      ["cmxo5u2sv00aaigohr8m9shjn", "stiff-barra"],
      ["cmxo5u5fm00v1igohe9gvgsqz", "afundo-halteres"],
      ["cmxo5u9c101neigoh4z895fgu", "flexao-bracos"],
      ["cmxo5u52m00sbigohy33twhrf", "crucifixo-reto-halteres"],
      ["cmxo5u54a00spigohwny3k9sq", "rosca-martelo-halteres"],
      ["cmxo5u9b001n6igohhf812tdh", "barra-fixa-pronada"],
      ["cmxo5u2jw008eigohszjaqtfv", "triceps-testa-barra"],
      ["cmxo5u2n10092igohmvitlc3h", "rosca-scott-barra"],
      ["cmxo5u5o500wnigohgcandzdn", "remada-unilateral-halter"],
      ["cmxo5u4yg00rdigoh7sgv5z4t", "rosca-concentrada-halter"],
      ["cmxo5u8oq01ieigohpzsof6h7", "panturrilha-sentado-maquina"],
      ["cmxo5u8r001iwigoh9c2q7z4m", "cadeira-flexora"],
      ["cmxo5u4jm00o5igohuqcc6bzh", "paralelas-peitoral"],
      ["cmxo5u6jz012jigohfd0epetz", "encolhimento-halteres"],
      ["cmxo5u7mn01adigoh3r8p4hz6", "elevacao-pernas-barra-fixa"],
    ];
    for (const [id, expected] of cases) {
      assert.equal(
        resolveExerciseCover({
          exerciseId: id,
          name: "Nome Alterado",
          equipment: "Qualquer",
        }),
        expected,
      );
    }
  });

  it("retorna null para exercícios não mapeados (sem exibir movimento incorreto)", () => {
    assert.equal(
      resolveExerciseCover({
        exerciseId: "cmxo5u2dw0072igoh093nmpfo",
        name: "Ponte de Glúteos com Barra",
        equipment: "Barra Livre",
      }),
      null,
    );
    assert.equal(
      resolveExerciseCover({
        exerciseId: "outro-id-2",
        name: "Supino Reto com Halteres",
        equipment: "Halteres",
      }),
      null,
    );
    assert.equal(
      resolveExerciseCover({
        exerciseId: "outro-id-3",
        name: "Supino Reto com Barra",
        equipment: "Máquina Articulada",
      }),
      null,
    );
    assert.equal(
      resolveExerciseCover({
        exerciseId: "outro-id-4",
        name: "Panturrilha em Pé",
        equipment: "Máquina",
      }),
      null,
    );
  });

  it("aceita fallback apenas quando nome normalizado e equipamento coincidem exatamente", () => {
    assert.equal(
      resolveExerciseCover({
        exerciseId: "seed-portavel-1",
        name: "Tríceps Corda na Polia",
        equipment: "Polia / cabo",
      }),
      "triceps-corda-polia",
    );
    assert.equal(
      resolveExerciseCover({
        exerciseId: "seed-portavel-2",
        name: "Crucifixo na Polia Cruzada",
        equipment: "Polia / Cabo",
      }),
      "crucifixo-polia-cruzada",
    );
  });

  it("seleciona o hero pelo conteúdo real, nunca apenas pela letra A/B/C", () => {
    assert.deepEqual(
      resolveDetailHeroBackdrop({
        name: "Peito, Ombro Anterior e Tríceps",
        exercises: [
          {
            name: "Supino Reto com Barra",
            muscleGroup: "Peito",
            equipment: "Barra Livre",
          },
        ],
      }),
      { basePath: "/detalhes-treino-assets/fundos", name: "cabecalho-supino" },
    );

    assert.deepEqual(
      resolveDetailHeroBackdrop({
        name: "Costas e Bíceps",
        exercises: [
          {
            name: "Puxada Frontal Aberta na Polia",
            muscleGroup: "Costas",
            equipment: "Polia / Cabo",
          },
        ],
      }),
      { basePath: "/treinos-assets/fundos", name: "estacao-polia" },
    );

    assert.deepEqual(
      resolveDetailHeroBackdrop({
        name: "Pernas e Ombros",
        exercises: [
          {
            name: "Leg Press 45°",
            muscleGroup: "Quadríceps",
            equipment: "Máquina",
          },
          {
            name: "Agachamento Livre",
            muscleGroup: "Pernas",
            equipment: "Barra Livre",
          },
        ],
      }),
      { basePath: "/treinos-assets/fundos", name: "leg-press-45" },
    );

    assert.deepEqual(
      resolveDetailHeroBackdrop({
        name: "Mobilidade e Core",
        exercises: [
          {
            name: "Prancha Isométrica",
            muscleGroup: "Abdômen",
            equipment: "Peso Corporal",
          },
        ],
      }),
      { basePath: "/treinos-assets/fundos", name: "academia" },
    );
  });

  it("calcula total de séries prescritas dinamicamente", () => {
    assert.equal(calculateTotalPrescribedSets([]), 0);
    assert.equal(calculateTotalPrescribedSets([{ sets: 4 }]), 4);
    assert.equal(
      calculateTotalPrescribedSets([
        { sets: 4 },
        { sets: 3 },
        { sets: 3 },
        { sets: 3 },
      ]),
      13,
    );
    assert.equal(
      calculateTotalPrescribedSets([
        { sets: 4 },
        { sets: 4 },
        { sets: 3 },
        { sets: 3 },
        { sets: 2 },
        { sets: 3 },
      ]),
      19,
    );
    assert.equal(
      calculateTotalPrescribedSets([{ sets: 3 }, { sets: -1 }, { sets: Number.NaN }]),
      3,
    );
  });
});
