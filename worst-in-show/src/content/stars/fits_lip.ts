/** The upper lip of a ready made character, where a moustache goes: x, y. Only where the rule in shared/fit is wrong. */
export const LIPS: Record<string, [x: number, y: number]> = {
  // a nose to stay under
  fox: [500, 586], lion: [500, 530], unicorn: [500, 628], shark: [500, 532], penguin: [500, 572], dragon: [500, 506], pirate: [500, 572], mermaid: [500, 542], queen: [500, 604], agent: [503, 526],
  heroine: [505, 520], panda: [500, 516], wizard: [500, 632], dog: [500, 556], ballerina: [500, 486], hero: [500, 506], giraffe: [500, 478], tiger: [500, 520], viking: [500, 580], fairy: [500, 582],
  bear: [500, 492], scientist: [500, 586], frog: [500, 425], gran: [450, 584], owl: [500, 600], detective: [495, 602], raccoon: [500, 566], cactus: [500, 480], monkey: [500, 496], pig: [500, 576],
  turtle: [500, 520], yeti: [500, 502], moose: [500, 632], snowman: [496, 542], cow: [500, 656], rabbit: [500, 558], rooster: [500, 432], sheep: [500, 632],
  // no nose at all, so just above the mouth
  robot: [500, 418], avocado: [500, 504], octopus: [500, 542], bee: [500, 520], cupcake: [500, 630], ghost: [500, 462], burger: [500, 462], gingerbread: [500, 388], pineapple: [500, 622],
  // the face looks to the side: out there, under the end of the nose
  trex: [690, 330], flamingo: [650, 420], hedgehog: [752, 496],
};
