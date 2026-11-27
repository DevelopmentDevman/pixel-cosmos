# Pixel Cosmos

![Pixel Cosmos: the Sun, eight planets, Earth with its Moon, and a drifting astronaut](assets/preview.png)

A pixel-art solar system theme for the Claude desktop and mobile apps. The backdrop is a generated
320x180 pixel scene: the Sun glowing in the top-left corner, and all eight planets resting on dotted
orbits around it. Earth shows real continents (Natural Earth 110m land, public domain) under a soft
atmosphere, with the Moon orbiting it every 40 seconds. Jupiter has its red spot, Saturn its rings,
and stars twinkle while a little rocket drifts past. Messages draw as hard-edged pixel windows in a
monospace font, with neon borders and a stepped drop shadow.

The scene is built by `scripts/make-scene.mjs`, which writes `hooks/scene.ts`. Edit the generator,
then run `node scripts/make-scene.mjs`. The theme is dark only.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install pixel-cosmos --marketplace DevelopmentDevman/pixel-cosmos
```

Answer `y` to add the marketplace, then pick a scope (user scope is first; press Enter).

From a shell:

```
claude plugin install pixel-cosmos --marketplace DevelopmentDevman/pixel-cosmos
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins,
Add marketplace with `DevelopmentDevman/pixel-cosmos`, then Add plugin.

## Turning it on and off

Type these at the prompt in any chat:

```
/pixel-cosmos on
/pixel-cosmos off
/pixel-cosmos
```

`/pixel-cosmos` on its own switches between on and off. Your choice is remembered, so new chats start the way you left it.

## Credits

Earth's coastlines come from [Natural Earth](https://www.naturalearthdata.com/) 110m land, which is
in the public domain.
