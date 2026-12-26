"""Conservative engineering discovery. A path match is never permission to publish or train."""
import re
from pathlib import Path

CAD = set("dwg dxf dgn iges igs stp step ifc stl sat brep idw iam ipt rvt rfa nwc nwd nwf gp4".split())
ANALYSIS = set("inp runx fem gwwx opi genkey jnt sdb std cdb dball kxx cii ans rst cae odb sim".split())
SURVEY = set("sgy segy las laz xyz pts e57 a00 tfw jgw shp shx".split())
DOCS = set("pdf doc docx docm xls xlsx xlsm xlsb ppt pptx txt csv ods odt rtf tif tiff".split())
PACKS = set("zip rar 7z tar gz".split())
IGNORE = set("msg eml mpp xer mov mp4 wmv heic avi exe dll bat cmd lnk url ps1 py sh tmp bak dwl dwl2".split())


def terms(expr):
    return re.compile(r"(?<![a-z])(?:" + expr + r")(?![a-z])", re.I)


NON_ENGINEERING = terms(
    r"progress|schedules?|tracking|tracker|delivery|purchase requisition|inspection checklist|punchlist|mr\.|"
    r"invoice|commercial|pricing|prices?|price list|payment|salary|timesheets?|tax|payroll|claims?|cash ?flow|"
    r"roster|passport|cv|personnel|manpower|attendance|crew list|manhours?|billing|purchase orders?|"
    r"progress (?:tracker|reports?|measurement)|(?:daily|weekly|monthly) reports?|meeting|minutes|mom|"
    r"insurance|budget|costs?|quotation|financial|letter|correspondence|curriculum vitae|resume|rates?|"
    r"contact list|organization chart|medical|leave form|expense|rfq|po|commercial bid evaluation|cbe"
)
PROCUREMENT = terms(
    r"mr|rqs|tbe|mto[s]?|bom|material[s]? (?:requisitions?|take[ -]?offs?|requests?|selection reports?)|"
    r"bill of materials|technical bid evaluations?|technical evaluations?|data[ -]?sheets?|technical data"
)
SPEC = terms(r"spe|spc|specs?|specifications?|technical requirements?|design criteria|engineering standards?|gs[.-][a-z]{2}[.-][0-9]+")
REGISTER = terms(r"medr|mdr|mddr|mdrl|vdrl|master (?:deliverables?|documents?|drawings?) (?:register|list)")
ENGINEERING = terms(
    r"dwg|cal|bod|dbs|pdr|des|iso|isometrics?|drawings?|calculations?|design|engineering|fabrication|"
    r"tie[ -]?in|rigging|grillage|seafastening|sea fastening|jacket|piles?|pile ?driving|lifting|load[ -]?out|"
    r"upending|riser|spool|pipeline|pipelay|plem|installation|general arrangement|as[ -]?built|method statement|"
    r"pre[ -]?commissioning|hydrotest|p&id|pfd|welding procedure|wps|pqr|itp|ndt procedure|wall thickness|"
    r"stress analysis|stability analysis|structural|bathymetr(?:y|ic)|geotechnical|geophysical|metocean|"
    r"soil investigation|route survey|equipment layout|subsea|topside|mudmat|field layout|scantling|cathodic protection"
)
NATIVE_PATH = terms(r"sacs|moses|usfos|pdms|olga|orcaflex|computer ?models?|part k software|staad|abaqus|ansys|caesar ii")
CONTEXT = terms(r"procurement|tbe|specs?|vendor|native|engineering|eng dwg|t&i|tni|as[ -]?built|drawings?|survey|design|quality|qaqc|technical|fabrication|calculation")


def classify(path, title=""):
    p = Path(path)
    ext = p.suffix.lower().lstrip(".")
    if re.search(r"(?i)crew (?:member|certificate)|personal data|passport|payroll|medical cert", path):
        return "excluded"
    if ext in IGNORE or p.name.startswith((".", "~$")):
        return "excluded"
    if ext in CAD:
        return "native CAD"
    if ext in ANALYSIS:
        return "native analysis"
    if ext in SURVEY:
        return "native survey"
    if NATIVE_PATH.search(path) and ext not in DOCS | PACKS:
        return "native companion"
    # Folder names alone do not make an offer an engineering deliverable.
    text = re.sub(r"[_]+", " ", p.stem + " " + title)
    if NON_ENGINEERING.search(text) and not REGISTER.search(text):
        return "excluded"
    if ext in PACKS:
        return "review"
    if ext == "dcm":
        return "review"
    if ext in DOCS:
        if REGISTER.search(text):
            return "register"
        if PROCUREMENT.search(text):
            return "technical procurement"
        if SPEC.search(text):
            return "specification"
        if ENGINEERING.search(text):
            return "engineering"
        if NATIVE_PATH.search(path):
            return "native companion"
    if CONTEXT.search(path) or ext in DOCS:
        return "review"
    return "excluded"

# A register can also contain general project administration, even on technical sheets.
OUT_OF_SCOPE = terms(
    r"sshe|hse plan|infectious disease|audit|manpower|incident and anomaly|project incident|void(?:ed)?|"
    r"cancel(?:led|ed)|superseded|emergency response|bunkering|logistics? management|procurement plan|"
    r"mobili[sz]ation plan|transiting management|marine spread management|personnel|crew|field entry permit"
)


def admit_title(title):
    """An additional exclusion check for an already selected engineering register row."""
    text = title.replace("_", " ").strip()
    return bool(text) and not (NON_ENGINEERING.search(text) or OUT_OF_SCOPE.search(text))
