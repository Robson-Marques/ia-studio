// Fábrica genérica: envolve um ícone lucide-react em um wrapper animate-ui,
// pra nomes que o registro oficial do animate-ui/icons-lucide não tem (plug,
// home, shield, filter, alert-*, check-circle, network, workflow, ticket,
// user-plus, messages-square, more-*, inbox, square, git-branch, code, layout-grid,
// history, database).
//
// A animação default: scale + shake suave no hover. Simples, discreta, serve
// pra qualquer glifo. Não tenta imitar a animação nativa de cada ícone animate-ui
// (que redesenhava o SVG com variants por path) — custaria recriar os 21.
'use client';
import * as React from 'react';
import { motion } from 'motion/react';
import { IconWrapper, useAnimateIconContext, getVariants } from '@animate-ui/react/icons';

const animations = {
  default: {
    wrap: {
      initial: { scale: 1, rotate: 0 },
      animate: {
        scale: [1, 1.18, 0.95, 1.06, 1],
        rotate: [0, -8, 7, -3, 0],
        transition: { duration: 0.65, ease: 'easeInOut' },
      },
    },
  },
};

export function makeAnimatedLucide(LucideGlyph, displayName) {
  function Inner({ size, ...props }) {
    const { controls } = useAnimateIconContext();
    const variants = getVariants(animations);
    return (
      <motion.span
        style={{ display: 'inline-flex', lineHeight: 0 }}
        variants={variants.wrap}
        initial="initial"
        animate={controls}
      >
        <LucideGlyph size={size} {...props} />
      </motion.span>
    );
  }
  Inner.displayName = `AnimatedLucide(${displayName || 'Icon'})`;
  const Exported = React.forwardRef((props, ref) => (
    <IconWrapper icon={Inner} ref={ref} {...props} />
  ));
  Exported.displayName = displayName || 'AnimatedLucideIcon';
  return Exported;
}
