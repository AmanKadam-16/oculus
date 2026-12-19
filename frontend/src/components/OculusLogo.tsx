interface OculusLogoProps {
  className?: string;
}

export function OculusLogo({ className = "h-8 w-8" }: OculusLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="oculus-rail-bg"
          x1="6"
          y1="4"
          x2="58"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#27272A" />
          <stop offset="100%" stopColor="#09090B" />
        </linearGradient>
        <linearGradient
          id="oculus-rail-iris"
          x1="22"
          y1="22"
          x2="42"
          y2="42"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="url(#oculus-rail-bg)"
        stroke="#3F3F46"
        strokeWidth="1.5"
      />
      <path
        d="M11.5 32C16.2 22.8 23.4 18 32 18C40.6 18 47.8 22.8 52.5 32C47.8 41.2 40.6 46 32 46C23.4 46 16.2 41.2 11.5 32Z"
        stroke="#FAFAFA"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="32" r="9.2" stroke="url(#oculus-rail-iris)" strokeWidth="3" />
      <circle cx="32" cy="32" r="3.4" fill="#FAFAFA" />
    </svg>
  );
}
