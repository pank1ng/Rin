# React Bits Staggered Menu — source attribution

Source: https://github.com/DavidHDev/react-bits/tree/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/src/ts-default/Components/StaggeredMenu
Registry: https://reactbits.dev/r/StaggeredMenu-TS-CSS.json
Retrieved 2026-12-11 via the GitHub Contents / Git blob API (raw host was unreachable).

The local `BasementStaggeredMenu.tsx` and `.css` retain the source GSAP layered panel, item entrance, numbering, close animation, toggle text cycle and icon rotation. Soyverse extensions: in-app room navigation, nested settings slot, active item, contrast-invert rows, closed-panel inert state, click-away/backdrop, Escape/focus trap, reduced-motion panel choreography and tween cleanup. Original demo logo/social links are not rendered.

Dependencies: GSAP `^3.13.0` (installed 3.15.1, Standard no-charge license https://gsap.com/standard-license); existing Squish Switch reused for appearance.

Original source SHA256:
- TSX: `be9a613b39ab134538bb795e118f692084163a14eaa80b70532719d52f35554f`
- CSS: `b1e7ddc1ce77a0e5d84908b64cd89f02eea33c9986ef1b0bd2a0fa031e0438d0`

Upstream license (retain with distribution; includes Commons Clause restriction):

```text
MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**

The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. **You may not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a ported version.**

What you make with the tools is yours to use. You can use exported code, images, videos, and audio files in any personal or commercial application, website, or product, including paid ones. **You may not sell or redistribute the exports on their own, either individually or as the product itself, such as a sound, texture, background, or template pack.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
