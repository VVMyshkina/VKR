import React from "react";
import texture from "../../assets/texture2.png";

type Sleeve1Props = {
    xLength: number;
    strokeWidth?: number;
    color?: string;
    fill?: string;
    textureScale?: number;
}

export const Sleeve1: React.FC<Sleeve1Props> = ({
                                                  xLength,
                                                  strokeWidth = 2.5,
                                                  color = "#000000",
                                                  fill = "#ffffff",
                                                  textureScale = 100,
                                              }) => {
    const viewBoxHeight = 400 + xLength;

    const patternSize = 20 * (textureScale / 100);

    return (
        <svg
            viewBox={`0 0 300 ${viewBoxHeight}`}
            width="300"
            height={viewBoxHeight}
            xmlns="http://www.w3.org/2000/svg"
        >
            <defs>
                <pattern
                    id="knitTexture1"
                    patternUnits="userSpaceOnUse"
                    width={patternSize}
                    height={patternSize}
                >
                    <image
                        href={texture}
                        width={patternSize}
                        height={patternSize}
                        preserveAspectRatio="xMidYMid slice"
                    />
                </pattern>
            </defs>
            <path
                d={`M 30 15
                    L 27.5 ${40 + xLength}
                    L 25 ${75 + xLength}
                    L 22.5 ${110 + xLength}
                    L 17.5 ${140 + xLength}
                    L 10 ${165 + xLength}
                    L 12.5 ${172.5 + xLength}
                    L 87.5 ${172.5 + xLength}
                    L 90 ${165 + xLength}
                    L 82.5 ${140 + xLength}
                    L 77.5 ${110 + xLength}
                    L 75 ${75 + xLength}
                    L 72.5 ${40 + xLength}
                    L 70 15 Z`}
                fill={fill === "texture" ? "url(#knitTexture1)" : fill}
                stroke={color}
                strokeWidth={strokeWidth}
            />
        </svg>
    );
};