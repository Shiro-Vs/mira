import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { palette } from '../constants/theme';

interface MiraLogoProps {
  size?: number;
}

export function MiraLogo({ size = 80 }: MiraLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" fill="none">
      <Path
        d="M522 66 C260 66 66 266 66 512 C66 766 268 958 548 958 C590 958 614 950 614 934 C614 920 594 912 560 906 C362 872 246 710 246 512 C246 312 360 156 516 106 C540 98 548 88 544 76 C540 68 532 66 522 66 Z"
        fill={palette.logoTerracotta}
      />
      <Circle cx="756" cy="289" r="84" fill={palette.logoClay} />
      <Path
        d="M276 502 C264 506 262 522 268 548 C306 746 446 892 612 892 C780 892 920 744 956 546 C962 518 958 504 944 500 C930 496 918 508 908 534 C862 658 750 742 612 742 C474 742 364 658 318 534 C308 508 292 496 276 502 Z"
        fill={palette.logoSand}
      />
    </Svg>
  );
}
