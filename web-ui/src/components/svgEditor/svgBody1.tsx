import React from "react";
import texture from "../../assets/texture1.jpg";

type Body1Props = {
    xLength: number;
    strokeWidth?: number;
    color?: string;
    fill?: string;
    textureScale?: number;
};

export const Body1: React.FC<Body1Props> = ({
                                                xLength,
                                                strokeWidth = 2.5,
                                                color = "#000000",
                                                fill = "#ffffff",
                                                textureScale = 100,
                                            }) => {
    // динамический viewBox
    const viewBoxHeight = 600 + xLength / 2;

    // рассчитываем размер паттерна (чем меньше — тем плотнее текстура)
    const patternSize = 81 * (textureScale / 100);

    return (
        <svg
            viewBox={`0 0 300 ${viewBoxHeight}`}
            width="300"
            height={viewBoxHeight}
            xmlns="http://www.w3.org/2000/svg"
        >
            {/* 🔹 Определяем паттерн с текстурой */}
            <defs>
                <pattern
                    id="knitTexture"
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

            {/* 🔹 Тело */}
            <path
                d={`M 60 50 
                    L 60 ${250 + xLength} 
                    L 75 ${280 + xLength} 
                    L 225 ${280 + xLength}
                    L 240 ${250 + xLength}
                    L 240 50 
                    L 220 30 
                    L 190 20 
                    L 160 15 
                    L 140 15 
                    L 110 20 
                    L 80 30 
                    Z`}
                fill={fill === "texture" ? "url(#knitTexture)" : fill} // 👈 если fill="texture", заливаем паттерном
                stroke={color}
                strokeWidth={strokeWidth}
            />
        </svg>
    );
};
