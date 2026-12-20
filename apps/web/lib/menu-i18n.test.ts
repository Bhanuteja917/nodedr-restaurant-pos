import assert from "node:assert/strict";
import test from "node:test";
import { localDescription, localName, localizeMenu, searchableName } from "./menu-i18n.ts";

const menu = [
  {
    id: "c1",
    name: "Ghee Dosa",
    translations: { hi: { name: "घी डोसा" } },
    items: [
      {
        id: "i1",
        name: "Masala Dosa",
        description: "Crispy rice crepe",
        price: "110.00",
        translations: { hi: { name: "मसाला डोसा", description: "  " } },
        modifierGroups: [
          {
            modifierGroup: {
              id: "g1",
              name: "Extras",
              translations: {},
              modifiers: [{ id: "m1", name: "Cheese", translations: { hi: { name: "चीज़" } } }],
            },
          },
        ],
        comboComponents: [{ componentItemId: "i2", componentItem: { name: "Poha", translations: { hi: { name: "पोहा" } } } }],
      },
    ],
  },
];

test("a dish shows its name in the chosen language and falls back when a field is blank", () => {
  const item = menu[0].items[0];
  assert.equal(localName(item, "hi"), "मसाला डोसा");
  assert.equal(localName(item, "ta"), "Masala Dosa");
  assert.equal(localDescription(item, "hi"), "Crispy rice crepe");
  assert.equal(localName({ name: "Poha" }, "hi"), "Poha");
  assert.equal(localName({ name: "Poha", translations: null }, "hi"), "Poha");
});

test("the whole menu switches language without touching ids or prices", () => {
  const hi = localizeMenu(menu, "hi");
  const item = hi[0].items[0];
  assert.equal(hi[0].name, "घी डोसा");
  assert.equal(item.name, "मसाला डोसा");
  assert.equal((item as { originalName?: string }).originalName, "Masala Dosa");
  assert.equal(item.description, "Crispy rice crepe");
  assert.equal(item.price, "110.00");
  assert.equal(item.modifierGroups[0].modifierGroup.name, "Extras");
  assert.equal(item.modifierGroups[0].modifierGroup.modifiers[0].name, "चीज़");
  assert.equal(item.comboComponents[0].componentItem.name, "पोहा");
  assert.equal(menu[0].items[0].name, "Masala Dosa", "the original menu is not changed");
  assert.deepEqual(localizeMenu(menu, "en"), menu);
});

test("search finds a dish by its shown name and by the name as typed", () => {
  const item = localizeMenu(menu, "hi")[0].items[0] as { name: string; originalName?: string };
  assert.equal(searchableName(item), "मसाला डोसा Masala Dosa");
  assert.equal(searchableName({ name: "Poha" }), "Poha");
});
