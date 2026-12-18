"""Run the reviewed synthetic tutor/grading corpus using the production OpenAI text path."""
import argparse
import sys
from pathlib import Path


sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from eval_harness import main as evaluate
from openai_responses import text_model


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model",default=text_model())
    parser.add_argument("--allow-synthetic-api",action="store_true",required=True)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--replies-output",type=Path)
    args = parser.parse_args()
    options = ["run","--label","school-openai-responses","--model",args.model,
               "--allow-synthetic-api","--output",str(args.output)]
    if args.replies_output:
        options.extend(["--replies-output",str(args.replies_output)])
    evaluate(options)
