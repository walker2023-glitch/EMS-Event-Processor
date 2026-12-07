
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from openpyxl import load_workbook, Workbook
from openpyxl.styles import Font, PatternFill, Alignment

from pydantic import BaseModel

from .processor import process_workbook
from datetime import datetime, date, time


app = FastAPI(title="EMS Event Processor API")


# Allow communication between the frontend and backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# Main endpoint
@app.get("/")
def home():
    return {"message": "EMS Event Processor API is running"}


# Check backend connection
@app.get("/api/health")
def health():
    return {"status": "ok"}


# Convert Excel sheet rows into dictionaries
def read_sheet(workbook, sheet_name):
    sheet = workbook[sheet_name]
    rows = sheet.iter_rows(values_only=True)

    headers = next(rows)

    return [
        dict(zip(headers, row))
        for row in rows
    ]


# Upload and process EMS Excel files
@app.post("/api/upload")
def upload_file(file: UploadFile = File(...)):
    filename = file.filename or ""
    extension = Path(filename).suffix.lower()

    # Validate file extension
    if extension not in [".xls", ".xlsx"]:
        raise HTTPException(
            status_code=400,
            detail="Please upload a valid Excel file."
        )

    # Validate file size (20 MB maximum)
    max_size = 20 * 1024 * 1024
    contents = file.file.read(max_size + 1)

    if len(contents) > max_size:
        raise HTTPException(
            status_code=413,
            detail="The file is too large."
        )

    # Create temporary files for processing
    with TemporaryDirectory() as temp_dir:
        input_path = Path(temp_dir) / f"input{extension}"
        output_path = Path(temp_dir) / "processed.xlsx"

        input_path.write_bytes(contents)

        # Run the existing EMS processor
        result = process_workbook(input_path, output_path)

        if not result.success:
            raise HTTPException(
                status_code=400,
                detail="Unable to process the Excel workbook."
            )

        # Read the processed Excel workbook
        workbook = load_workbook(
            output_path,
            read_only=True,
            data_only=True
        )

        try:
            events = read_sheet(
                workbook,
                "Events"
            )

            equipment_requests = read_sheet(
                workbook,
                "Equipment Requests"
            )

            equipment_summary = read_sheet(
                workbook,
                "Equipment Summary"
            )

        finally:
            workbook.close()

        # Read the actual processing issues
        issues = []

        if result.issues_path is not None:
            issues_workbook = load_workbook(
                result.issues_path,
                read_only=True,
                data_only=True
            )

            try:
                issues = read_sheet(
                    issues_workbook,
                    "Issues"
                )

            finally:
                issues_workbook.close()

        # Return processed information to the frontend
        return {
            "message": "File processed successfully",
            "filename": filename,
            "event_count": result.event_count,
            "equipment_request_count": result.equipment_request_count,
            "summary_row_count": result.summary_row_count,
            "issue_count": result.issue_count,
            "warnings": result.warnings,
            "events": events,
            "equipment_requests": equipment_requests,
            "equipment_summary": equipment_summary,
            "issues": issues
        }


# Data received from the frontend for Excel export
class ExportRequest(BaseModel):
    events: list[dict]
    issues: list[dict]


# Format an Excel worksheet
def format_sheet(sheet):

    # Format the header row
    for cell in sheet[1]:
        cell.font = Font(
            bold=True,
            color="FFFFFF"
        )

        cell.fill = PatternFill(
            fill_type="solid",
            fgColor="28777D"
        )

        cell.alignment = Alignment(
            vertical="center",
            wrap_text=True
        )

    # Set header height
    sheet.row_dimensions[1].height = 30

    # Keep headers visible when scrolling
    sheet.freeze_panes = "A2"

    # Enable column filters
    sheet.auto_filter.ref = sheet.dimensions

    # Automatically adjust column widths
    for column in sheet.columns:
        column_letter = column[0].column_letter

        max_length = max(
            len(str(cell.value or ""))
            for cell in column
        )

        sheet.column_dimensions[column_letter].width = min(
            max(max_length + 3, 15),
            60
        )

        # Format the remaining cells
    for row in sheet.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(
                vertical="top",
                wrap_text=True
            )

            # Prevent imported text from becoming Excel formulas
            if cell.data_type == "f":
                cell.data_type = "s"
                continue

            # Identify the column
            header = sheet.cell(
                row=1,
                column=cell.column
            ).value

            # Convert event dates
            if header == "Event Date":
                if isinstance(cell.value, str):
                    try:
                        cell.value = date.fromisoformat(cell.value)
                    except ValueError:
                        continue

                if isinstance(cell.value, date):
                    cell.number_format = "mm/dd/yyyy"

            # Convert reservation and event times
            elif header in [
                "Reservation Start",
                "Reservation End",
                "Event Start",
                "Event End"
            ]:
                if isinstance(cell.value, str):
                    try:
                        cell.value = datetime.fromisoformat(cell.value)
                    except ValueError:
                        try:
                            cell.value = time.fromisoformat(cell.value)
                        except ValueError:
                            continue

                if isinstance(cell.value, datetime):
                    cell.number_format = "mm/dd/yyyy h:mm AM/PM"

                elif isinstance(cell.value, time):
                    cell.number_format = "h:mm AM/PM"


# Export event planning information to Excel
@app.post("/api/export")
def export_excel(data: ExportRequest):

    # Create a new Excel workbook
    workbook = Workbook()

    # --------------------------------------------------
    # SHEET 1: EVENT PLANNING
    # --------------------------------------------------

    planning_sheet = workbook.active
    planning_sheet.title = "Event Planning"

    # Add column headers
    planning_sheet.append([
        "EMS Event ID",
        "Reservation ID",
        "Book ID",
        "Event Name",
        "Event Date",
        "Location",
        "Primary Contact",
        "Additional Contacts",
        "Reservation Start",
        "Event Start",
        "Event End",
        "Reservation End",
        "EMS Status",
        "EMS Notes",
        "Planning Status",
        "Planning Notes"
    ])

    # Add event information
    for event in data.events:
        planning_sheet.append([
            event.get("emsEventId"),
            event.get("reservationId"),
            event.get("bookId"),
            event.get("name"),
            event.get("date"),
            event.get("location"),
            event.get("contact"),
            event.get("additionalContacts"),
            event.get("reservationStart"),
            event.get("eventStart"),
            event.get("eventEnd"),
            event.get("reservationEnd"),
            event.get("emsStatus"),
            event.get("emsNotes"),
            event.get("status"),
            event.get("notes")
        ])

    # Format the Event Planning sheet
    format_sheet(planning_sheet)

    # --------------------------------------------------
    # SHEET 2: EQUIPMENT REQUESTS
    # --------------------------------------------------

    equipment_sheet = workbook.create_sheet("Equipment Requests")

    # Add column headers
    equipment_sheet.append([
        "EMS Event ID",
        "Reservation ID",
        "Event Name",
        "Event Date",
        "Location",
        "Equipment Category",
        "Equipment Description",
        "Quantity",
        "Request Notes"
    ])

    # Add equipment requests for each event
    for event in data.events:
        for request in event.get("sourceRequests", []):
            equipment_sheet.append([
                event.get("emsEventId"),
                event.get("reservationId"),
                event.get("name"),
                event.get("date"),
                event.get("location"),
                request.get("Equipment Category"),
                request.get("Equipment Description"),
                request.get("Quantity"),
                request.get("Request Notes")
            ])

    # Format the Equipment Requests sheet
    format_sheet(equipment_sheet)

    # --------------------------------------------------
    # SHEET 3: RESOURCE SUMMARY
    # --------------------------------------------------

    summary_sheet = workbook.create_sheet("Resource Summary")

    # Add column headers
    summary_sheet.append([
        "Equipment Category",
        "Equipment Description",
        "Total Quantity",
        "Request Count",
        "Associated Events",
        "Unknown Quantities"
    ])

    # Group equipment requests
    resource_summary = {}

    for event in data.events:
        for request in event.get("sourceRequests", []):

            category = request.get("Equipment Category") or ""
            description = request.get("Equipment Description") or ""
            quantity = request.get("Quantity")

            key = (category, description)

            if key not in resource_summary:
                resource_summary[key] = {
                    "quantity": 0,
                    "requests": 0,
                    "events": set(),
                    "unknown": 0
                }

            resource = resource_summary[key]

            resource["requests"] += 1
            resource["events"].add(event.get("id"))

            # Only include known numeric quantities
            if isinstance(quantity, (int, float)):
                resource["quantity"] += quantity
            else:
                resource["unknown"] += 1

    # Add resource summary rows
    for (category, description), resource in sorted(
        resource_summary.items()
    ):
        summary_sheet.append([
            category,
            description,
            resource["quantity"],
            resource["requests"],
            len(resource["events"]),
            resource["unknown"]
        ])

    # Format the Resource Summary sheet
    format_sheet(summary_sheet)

    # --------------------------------------------------
    # SHEET 4: ISSUES TO REVIEW
    # --------------------------------------------------

    issues_sheet = workbook.create_sheet("Issues to Review")

    # Add column headers
    issues_sheet.append([
        "EMS Event ID",
        "Event Name",
        "Event Date",
        "Location",
        "Issue Type",
        "Severity",
        "Issue Description",
        "Original Source Text",
        "Suggested Review Action",
        "Reservation ID",
        "Book ID",
        "Source File",
        "Source Sheet",
        "Source Page",
        "Source Row",
        "Review Status"
    ])

      # Add issue information
    for issue in data.issues:

        event = issue.get("event") or {}

        issues_sheet.append([
            event.get("emsEventId") or issue.get("relatedEventId"),
            event.get("name"),
            event.get("date"),
            event.get("location"),
            issue.get("type"),
            issue.get("severity"),
            issue.get("description"),
            issue.get("originalText"),
            issue.get("suggestedAction"),
            issue.get("reservationId"),
            issue.get("bookId"),
            issue.get("sourceFile"),
            issue.get("sourceSheet"),
            issue.get("sourcePage"),
            issue.get("sourceRow"),
            issue.get("reviewStatus", "Not Reviewed")
        ])

    # Format the Issues to Review sheet
    format_sheet(issues_sheet)

    # --------------------------------------------------
    # GENERATE AND RETURN THE EXCEL FILE
    # --------------------------------------------------

    # Save the workbook in memory
    output = BytesIO()

    workbook.save(output)
    workbook.close()

    # Move back to the beginning of the file
    output.seek(0)

    # Return the Excel file to the browser
    return StreamingResponse(
        output,
        media_type=(
            "application/vnd.openxmlformats-"
            "officedocument.spreadsheetml.sheet"
        ),
        headers={
            "Content-Disposition":
                'attachment; filename="EMS_Event_Planning.xlsx"'
        }
    )
