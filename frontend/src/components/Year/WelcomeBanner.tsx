import { T } from "../../theme";

interface WelcomeBannerProps {
    userName?: string;
    greeting?: string;
    quoteLine1?: string;
    avatarSrc?: string;
    title?: string;
}

const THEME = {
    // Fonts (Matches your design setup)
    fontBubble: T.code,
    fontTitle: "'Space Grotesk', sans-serif",

    // Layout Controls
    // Centered on mobile (-translate-x-1/2), but you can easily swap these based on the previous trick!
    bubblePositionClasses: "absolute top-0 left-1/2 -translate-x-1/2 sm:left-24 sm:translate-x-0",

    borderMain: T.blueink,
    borderBracket: T.blueink,
    bgBubble: T.white,
    textUser: T.darkgreen,
    textGreeting: T.blueink,
    bgAvatarVignette: "rgba(58,68,96,0.3)",
    bgAvatarVignetteColor: "58,68,96",
    bgMain: T.milk,
    bgOverlayColor: "238,225,179",
    textTitle: T.blueslate,
    textQuote: T.blueslate,
};

const WelcomeBanner = ({
                           userName = "TINA",
                           greeting = "Hey there sers p'o!",
                           title = "Welcome to GIC-Hub!",
                           quoteLine1 = 'Welcome to GIC-Hub, where you can explore and find GIC-related resources from your seniors. Feel free to explore and jlorng sers jbong works. (Jlorng with RESPONSIBILITY ^^ ).',
                           avatarSrc = "/assets/images/tina-mascot.png",
                       }: WelcomeBannerProps) => {
    return (
        <div
            className="relative w-full overflow-hidden"
    style={{
        backgroundColor: THEME.bgMain,
            border: `4px solid ${THEME.borderMain}`,
            boxShadow: `8px 8px 0 ${THEME.textTitle}`,
    }}
>
    {/* CSS Animation Injector */}
    <style>{`
                @keyframes welcomeBubblePop {
                    0%   { opacity: 0; transform: scale(0.6) translateY(6px); }
                    60%  { opacity: 1; transform: scale(1.08) translateY(-2px); }
                    100% { opacity: 1; transform: scale(1) translateY(0); }
                }
                @keyframes welcomeBubbleBob {
                    0%, 100% { transform: translateY(0); }
                    50%      { transform: translateY(-4px); }
                }
                .welcome-bubble-wrap {
                    animation: welcomeBubblePop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
                }
                .welcome-bubble-float {
                    animation: welcomeBubbleBob 2.6s ease-in-out 0.5s infinite;
                }
                @media (prefers-reduced-motion: reduce) {
                    .welcome-bubble-wrap, .welcome-bubble-float { animation: none; }
                }
            `}</style>

    {/* Subtle overlay gradients */}
    <div
        className="pointer-events-none absolute inset-0"
    style={{
        background: `linear-gradient(135deg, rgba(${THEME.bgOverlayColor},0.9) 0%, rgba(${THEME.bgOverlayColor},0) 25%), 
                                 linear-gradient(-45deg, rgba(${THEME.bgOverlayColor},0.9) 0%, rgba(${THEME.bgOverlayColor},0) 25%)`,
    }}
    />

    {/* Structural corner brackets */}
    {(["top-left", "top-right", "bottom-left", "bottom-right"] as const).map((pos) => (
        <CornerBracket key={pos} position={pos} color={THEME.borderBracket} />
    ))}

    <div className="relative flex flex-col gap-8 p-8 sm:flex-row sm:items-center sm:gap-10 sm:p-10">

        {/* Avatar panel */}
        <div className="relative mx-auto flex-shrink-0 sm:mx-0 ">

        {/* Speech bubble */}
        <div className={`${THEME.bubblePositionClasses} welcome-bubble-wrap`}>
    <div
        className="welcome-bubble-float relative rounded-sm px-3 py-2"
    style={{
        backgroundColor: THEME.bgBubble,
            border: `2px solid ${THEME.borderMain}`,
            boxShadow: `2px 2px 0 ${THEME.textTitle}`,
    }}
>
    <p
        className="whitespace-nowrap text-xs font-bold sm:text-sm"
    style={{ fontFamily: THEME.fontBubble }}
>
    <span style={{ color: THEME.textUser }}>{userName}:</span>{" "}
    <span style={{ color: THEME.textGreeting }}>{greeting}</span>
    </p>

    {/* Diamond tail pointing down */}
    <span
        className="absolute -bottom-[7px] left-1/4 -translate-x-1/2 h-3 w-3 rotate-45"
    style={{
        backgroundColor: THEME.bgBubble,
            borderBottom: `2px solid ${THEME.borderMain}`,
            borderRight: `2px solid ${THEME.borderMain}`,
            boxShadow: `2px 2px 0 ${THEME.textTitle}`,
    }}
    />

    </div>

    </div>


    <div
    className="mt-6 flex h-[150px] w-[150px] items-center justify-center sm:h-[270px] sm:w-[270px]"
    style={{
        border: `4px solid ${THEME.borderMain}`,
            backgroundColor: THEME.bgMain,
            backgroundImage: `radial-gradient(circle, ${THEME.bgAvatarVignette} 0%, rgba(${THEME.bgAvatarVignetteColor},0) 70%)`,
    }}
>
    {avatarSrc ? (
            <img
                src={avatarSrc}
        alt={`${userName} avatar`}
        className="h-full w-full object-contain [image-rendering:pixelated]"
            />
    ) : (
        <span className="px-2 text-center font-mono text-xs" style={{ color: THEME.borderMain }}>
        avatar image
    </span>
    )}
    </div>
    </div>


    {/* Text content */}
    <div className="flex-1 text-center sm:text-left">
    <h1
        className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl md:text-[40px]"
    style={{ fontFamily: THEME.fontTitle, fontWeight: 800, color: THEME.textTitle }}
>
    {title}
    </h1>
    <p
    className="mt-3 text-base italic sm:text-lg"
    style={{ color: THEME.textQuote, opacity: 0.8 }}
>
    {quoteLine1}
    </p>
    </div>

    </div>
    </div>
);
};


interface CornerBracketProps {
    position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
    color: string;
}

const CornerBracket = ({ position, color }: CornerBracketProps) => {
    const baseStyle: React.CSSProperties = {
        position: "absolute",
        width: 16,
        height: 16,
    };

    const placementStyles: Record<CornerBracketProps["position"], React.CSSProperties> = {
        "top-left":     { top: 12,    left: 12,    borderTop: `3px solid ${color}`, borderLeft: `3px solid ${color}` },
        "top-right":    { top: 12,    right: 12,   borderTop: `3px solid ${color}`, borderRight: `3px solid ${color}` },
        "bottom-left":  { bottom: 12, left: 12,    borderBottom: `3px solid ${color}`, borderLeft: `3px solid ${color}` },
        "bottom-right": { bottom: 12, right: 12,   borderBottom: `3px solid ${color}`, borderRight: `3px solid ${color}` },
    };

    return <div style={{ ...baseStyle, ...placementStyles[position] }} />;
};

export default WelcomeBanner;