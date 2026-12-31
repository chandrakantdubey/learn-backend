def run_evals(cases, system):
    raise NotImplementedError("TODO: run_evals")


def compare_runs(baseline, current):
    raise NotImplementedError("TODO: compare_runs")


def gate(current, baseline, min_pass_rate=0.9, max_regressions=0):
    raise NotImplementedError("TODO: gate")
