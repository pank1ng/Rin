import "katex/dist/katex.min.css";
import React, { cloneElement, isValidElement, useEffect, useMemo, useRef } from "react";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import {
  base16AteliersulphurpoolLight,
  vscDarkPlus,
} from "react-syntax-highlighter/dist/esm/styles/prism";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import gfm from "remark-gfm";
import remarkMermaid from "../remark/remarkMermaid";
import { remarkAlert } from "remark-github-blockquote-alert";
import remarkMath from "remark-math";
import Lightbox, { SlideImage } from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Download from "yet-another-react-lightbox/plugins/download";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import { useColorMode } from "../utils/darkModeUtils";


const countNewlinesBeforeNode = (text: string, offset: number) => {
  let newlinesBefore = 0;
  for (let i = offset - 1; i >= 0; i--) {
    if (text[i] === "\n") {
      newlinesBefore++;
    } else {
      break;
    }
  }
  return newlinesBefore;
};

const isMarkdownImageLinkAtEnd = (text: string) => {
  const trimmed = text.trim();

  const match = trimmed.match(/(.*)(!\\[.*?\\]\\(.*?\\))$/s);

  if (match) {
    const [, beforeImage] = match;

    return beforeImage.trim().length === 0 || beforeImage.endsWith("\n");
  }

  return false;
};

type CodeRendererProps = React.ComponentPropsWithoutRef<'code'> & ExtraProps & {
  colorMode: 'light' | 'dark';
  sourceContent: string;
};

function CodeRenderer({ colorMode, sourceContent, ...props }: CodeRendererProps) {
  const [copied, setCopied] = React.useState(false);
  const { children, className, node, ...rest } = props;
  const match = /language-(\w+)/.exec(className || "");
  const curContent = sourceContent.slice(node?.position?.start.offset || 0);
  const isCodeBlock = curContent.trimStart().startsWith("```");
  const codeBlockStyle = {
    fontFamily: '"Fira Code", monospace',
    fontSize: "14px",
    fontVariantLigatures: "normal",
    WebkitFontFeatureSettings: '"liga" 1',
    fontFeatureSettings: '"liga" 1',
  };
  const inlineCodeStyle = {
    ...codeBlockStyle,
    fontSize: "13px",
  };
  const language = match ? match[1] : "";

  if (isCodeBlock) {
    return (
      <div className="relative group">
        <SyntaxHighlighter
          PreTag="div"
          className="rounded"
          language={language}
          style={colorMode === "dark" ? vscDarkPlus : base16AteliersulphurpoolLight}
          wrapLongLines={true}
          codeTagProps={{ style: codeBlockStyle }}
        >
          {String(children).replace(/\n$/, "")}
        </SyntaxHighlighter>
        <button
          className="absolute top-2 right-2 px-3 py-1.5 bg-w rounded-full text-sm bg-hover select-none invisible group-hover:visible"
          onClick={() => {
            navigator.clipboard.writeText(String(children));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
    );
  }

  return (
    <code
      {...rest}
      className={`bg-[#eff1f3] dark:bg-[#4a5061] h-[24px] px-[4px] rounded-md mx-[2px] py-[2px] text-neutral-800 dark:text-neutral-300 ${className || ""}`}
      style={inlineCodeStyle}
    >
      {children}
    </code>
  );
}

export function Markdown({ content, safe = false }: { content: string; safe?: boolean }) {
  const colorMode = useColorMode();
  const [index, setIndex] = React.useState(-1);
  const slides = useRef<SlideImage[]>();

  useEffect(() => {
    slides.current = undefined;
  }, [content]);



  const Content = useMemo(() => (
    <ReactMarkdown
      className="toc-content dark:text-neutral-300 leading-8"
      remarkPlugins={[gfm, remarkMermaid, remarkMath, remarkAlert]}
      children={content}
      rehypePlugins={safe ? [rehypeRaw, [rehypeSanitize, {
        ...defaultSchema,
        attributes: {
          ...defaultSchema.attributes,
          pre: [...(defaultSchema.attributes?.pre ?? []), ['className', 'mermaid_default', 'mermaid_dark', 'dark:hidden', 'dark:block', 'hidden']],
          code: [['className', /^language-./, 'math-inline', 'math-display']]
        }
      }], rehypeKatex] : [rehypeKatex, rehypeRaw]}
      components={{
        img({ node, src, ...props }) {
          const offset = node!.position!.start.offset!;
          const previousContent = content.slice(0, offset);
          const newlinesBefore = countNewlinesBeforeNode(
            previousContent,
            offset
          );
          const Image = ({
            rounded,
            scale,
          }: {
            rounded: boolean;
            scale: string;
          }) => (
            <img
              src={src}
              {...props}
              onClick={() => {
                show(src)
              }}
              className={`mx-auto ${rounded ? "rounded-[24px]" : ""}`}
              style={{ zoom: scale }}
            />
          );
          if (
            newlinesBefore >= 1 ||
            previousContent.trim().length === 0 ||
            isMarkdownImageLinkAtEnd(previousContent)
          ) {
            return (
              <span className="block w-full text-center my-4">
                <Image scale="0.75" rounded={true} />
              </span>
            );
          } else {
            return (
              <span className="inline-block align-middle mx-1 ">
                <Image scale="0.5" rounded={false} />
              </span>
            );
          }
        },
        code: (props) => (
          <CodeRenderer {...props} colorMode={colorMode} sourceContent={content} />
        ),
        blockquote({ children, ...props }) {
          return (
            <blockquote
              className="border-l-4 border-theme/50 pl-5 italic text-slate-500 dark:text-slate-400"
              {...props}
            >
              {children}
            </blockquote>
          );
        },
        em({ children, ...props }) {
          return (
            <em className="ml-[1px] mr-[4px]" {...props}>
              {children}
            </em>
          );
        },
        strong({ children, ...props }) {
          return (
            <strong className="mx-[1px]" {...props}>
              {children}
            </strong>
          );
        },

        ul({ children, className, ...props }) {
          const listClass = className?.includes("contains-task-list")
            ? "list-none pl-5"
            : "list-disc pl-5 mt-2";
          return (
            <ul className={listClass} {...props}>
              {children}
            </ul>
          );
        },
        ol({ children, ...props }) {
          return (
            <ol className="list-decimal pl-5" {...props}>
              {children}
            </ol>
          );
        },
        li({ children, ...props }) {
          return (
            <li className="pl-2 py-1" {...props}>
              {children}
            </li>
          );
        },
        a({ children, ...props }) {
          return (
            <a
              className="text-theme hover:underline underline-offset-4"
              {...props}
            >
              {children}
            </a>
          );
        },
        h1({ children, ...props }) {
          return (
            <h1
              id={children?.toString()}
              className="text-3xl md:text-4xl font-semibold tracking-[-0.04em] mt-6"
              {...props}
            >
              {children}
            </h1>
          );
        },
        h2({ children, ...props }) {
          return (
            <h2
              id={children?.toString()}
              className="text-2xl md:text-3xl font-semibold tracking-[-0.04em] mt-6"
              {...props}
            >
              {children}
            </h2>
          );
        },
        h3({ children, ...props }) {
          return (
            <h3
              id={children?.toString()}
              className="text-xl md:text-2xl font-semibold tracking-[-0.03em] mt-5"
              {...props}
            >
              {children}
            </h3>
          );
        },
        h4({ children, ...props }) {
          return (
            <h4
              id={children?.toString()}
              className="text-lg font-semibold tracking-[-0.03em] mt-5"
              {...props}
            >
              {children}
            </h4>
          );
        },
        h5({ children, ...props }) {
          return (
            <h5
              id={children?.toString()}
              className="text-base font-semibold mt-4"
              {...props}
            >
              {children}
            </h5>
          );
        },
        h6({ children, ...props }) {
          return (
            <h6
              id={children?.toString()}
              className="text-sm font-semibold mt-4"
              {...props}
            >
              {children}
            </h6>
          );
        },
        p({ children, node: _node, ...props }) {
          return (
            <p className="mt-2 py-1 text-[1.02rem] leading-8" {...props}>
              {children}
            </p>
          );
        },
        hr({ children: _children, ...props }) {
          return <hr className="my-4" {...props} />;
        },
        table: ({ node: _node, ...props }) => <table className="table" {...props} />,
        th: ({ node: _node, ...props }) => (
          <th className="px-4 py-2 border bg-gray-600" {...props} />
        ),
        td: ({ node: _node, ...props }) => (
          <td className="px-4 py-2 border" {...props} />
        ),
        sup: ({ children, ...props }) => (
          <sup className="text-xs mr-[4px]" {...props}>
            {children}
          </sup>
        ),
        sub: ({ children, ...props }) => (
          <sub className="text-xs mr-[4px]" {...props}>
            {children}
          </sub>
        ),
        section({ children, ...props }) {
          if (Object.prototype.hasOwnProperty.call(props, "data-footnotes")) {
            props.className = `${props.className || ""} mt-8`.trim();
          }
          const modifiedChildren = React.Children.map(children, (child) => {
            if (isValidElement(child) && child.props.node.tagName === "ol") {
              return cloneElement(child, {
                ...child.props,
                className: "list-decimal px-10 text-sm text-[#6B7280]",
              } as React.HTMLAttributes<HTMLParagraphElement>);
            }
            return child;
          });
          return <section {...props}>{modifiedChildren}</section>;
        },
        div({ children, node: _node, ...props }) {
          return <div {...props}>{children}</div>;
        },
      }}
    />), [colorMode, content, safe])



  const show = (src: string | undefined) => {
    let slidesLocal = slides.current;
    if (!slidesLocal) {
      const parent = document.getElementsByClassName("toc-content")[0];
      if (!parent) return;
      const images = parent.querySelectorAll("img");
      slidesLocal = Array.from(images)
        .map((image) => {
          const url = image.getAttribute("src") || "";
          const filename = url.split("/").pop() || "";
          const alt = image.getAttribute("alt") || "";
          return {
            src: url,
            alt: alt,
            imageFit: "contain" as const,
            download: {
              url: url,
              filename: filename,
            },
          };
        })
        .filter((slide) => slide.src !== "");
      slides.current = (slidesLocal);
    }
    const index = slidesLocal?.findIndex((slide) => slide.src === src) ?? -1;
    setIndex(index);
  };

  return (
    <>
      {Content}
      <Lightbox
        plugins={[Download, Zoom, Counter]}
        index={index}
        slides={slides.current}
        open={index >= 0}
        close={() => setIndex(-1)}
      />
    </>
  );
}
