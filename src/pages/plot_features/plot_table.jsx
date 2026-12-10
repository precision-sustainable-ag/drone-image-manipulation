import React, { useMemo, useState } from "react";
import { brapiRequest, csvRows, exportGeoJSON } from "../../utils/plotExport.mjs";
import FileSaver from "file-saver";
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Menu,
  MenuItem,
  Divider,
  Typography,
  TextField,
} from "@mui/material";
import { DataGrid, GridActionsCellItem } from "@mui/x-data-grid";
import EditIcon from "@mui/icons-material/Edit";
import SaveIcon from "@mui/icons-material/Save";
import CancelIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { PSAFigmaButton } from "shared-react-components/src";
import FlightAccordion from "../../components/FlightAccordion";

const PlotTable = ({ state, plotMapRef, onFeaturesChange }) => {
  const [editingRowId, setEditingRowId] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [anchorEl, setAnchorEl] = useState(null);
  const [rows, setRows] = useState(
    [...state.features.features].sort(
      (a, b) => a.properties.plot_num - b.properties.plot_num
    )
  );
  const [openDialog, setOpenDialog] = useState(false);
  const responseData = brapiRequest(state);
  const [paginationModel, setPaginationModel] = useState({
    pageSize: 10,
    page: 0,
  });

  const open = Boolean(anchorEl);

  const handleEditClick = (id, currentValue) => {
    setEditingRowId(id);
    setEditValue(currentValue);
  };

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleSaveClick = () => {
    if (editValue.length > 256) return;
    const updated = rows.map(row => row.id === editingRowId
      ? { ...row, properties: { ...row.properties, name: editValue } } : row);
    setRows(updated);
    onFeaturesChange?.(updated);
    setEditingRowId(null);
    setEditValue("");
  };

  const handleCancelClick = () => {
    setEditingRowId(null);
    setEditValue("");
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
  };

  const allColumns = useMemo(
    () => [
      {
        field: "plot_num",
        headerName: "Plot #",
        headerAlign: "center",
        align: "center",
        valueGetter: (params) => params.row.properties.plot_num,
      },
      {
        field: "plot_name",
        headerName: "Plot Name",
        headerAlign: "center",
        align: "center",
        valueGetter: (params) => params.row.properties.name,
        flex: 1,
        minWidth: 100,
        renderCell: (params) => {
          const isEditing = params.row.id === editingRowId;
          return isEditing ? (
            <div
              style={{
                position: "absolute",
                zIndex: 100000,
                backgroundColor: "white",
                padding: "8px",
                boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
                borderRadius: "4px",
                display: "flex",
                flexDirection: "row",
                gap: "8px",
                minWidth: "200px",
              }}
            >
              <TextField
                value={editValue}
                inputProps={{ maxLength: 256 }}
                onChange={(e) => setEditValue(e.target.value)}
                size="small"
                // Keep grid keyboard shortcuts out of the text editor.
                // Do not prevent the browser's native text-entry behavior.
                onKeyDown={(e) => e.stopPropagation()}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "8px",
                }}
              >
                <GridActionsCellItem
                  icon={<SaveIcon />}
                  label="Save"
                  onClick={handleSaveClick}
                  color="primary"
                />
                <GridActionsCellItem
                  icon={<CancelIcon />}
                  label="Cancel"
                  onClick={handleCancelClick}
                  color="inherit"
                />
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                width: "100%",
                minWidth: 0,
              }}
            >
              <span title={params.value} style={{
                flex: "1 1 0",
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}>{params.value}</span>
              <GridActionsCellItem
                icon={<EditIcon />}
                label="Edit"
                sx={{ flexShrink: 0 }}
                onClick={() =>
                  handleEditClick(params.row.id, params.row.properties.name)
                }
                color="inherit"
              />
            </div>
          );
        },
      },
      {
        field: "ndvi",
        headerName: "NDVI",
        headerAlign: "center",
        align: "center",
        valueGetter: (params) => params.row.properties.ndvi,
        renderCell: (params) => {
          const value = params.row.properties.ndvi;
          return value !== null && value !== undefined ? value.toFixed(5) : "";
        },
        minWidth: 100,
        flex: 1,
      },
      {
        field: "lai",
        headerName: "LAI",
        headerAlign: "center",
        align: "center",
        valueGetter: (params) => params.row.properties.lai,
        renderCell: (params) => {
          const value = params.row.properties.lai;
          return value !== null && value !== undefined ? value.toFixed(5) : "";
        },
        minWidth: 100,
        flex: 1,
      },
      {
        field: "gli",
        headerName: "GLI",
        headerAlign: "center",
        align: "center",
        valueGetter: (params) => params.row.properties.gli,
        renderCell: (params) => {
          const value = params.row.properties.gli;
          return value !== null && value !== undefined ? value.toFixed(5) : "";
        },
        minWidth: 100,
        flex: 1,
      },
      {
        field: "vari",
        headerName: "VARI",
        headerAlign: "center",
        align: "center",
        valueGetter: (params) => params.row.properties.vari,
        renderCell: (params) => {
          const value = params.row.properties.vari;
          return value !== null && value !== undefined ? value.toFixed(5) : "";
        },
        minWidth: 100,
        flex: 1,
      },
    ],
    [editingRowId, editValue]
  );

  const getFilteredColumns = (rows, allCols) => {
    return allCols.filter((column) => {
      if (state.analysis && ["gli", "vari"].includes(column.field)) return true;
      if (["plot_num", "plot_name", "actions"].includes(column.field)) {
        return true;
      }
      return rows.some((row) => {
        const value = column.valueGetter
          ? column.valueGetter({ row })
          : row.properties[column.field];
        return value !== null && value !== undefined && value !== "";
      });
    });
  };

  const columns = useMemo(
    () => getFilteredColumns(rows, allColumns),
    [rows, allColumns, state.analysis]
  );

  const exportTableAsCSV = () => {
    const columnsToExport = columns.filter(col => col.field !== "actions");
    const content = csvRows([
      columnsToExport.map(col => col.headerName),
      ...rows.map(row => columnsToExport.map(col =>
        col.valueGetter ? col.valueGetter({ row }) : row[col.field])),
    ]);
    FileSaver.saveAs(new Blob([content], { type: "text/csv;charset=utf-8" }), "plot_table.csv");
    handleClose();
  };

  const exportMetadataAsCSV = () => {
    const content = csvRows(Object.entries(state.field_features));
    FileSaver.saveAs(new Blob([content], { type: "text/csv;charset=utf-8" }), "field_metadata.csv");
    handleClose();
  };

  const exportShapefile = () => {
    if (!state.features?.features.length) return;
    const blob = new Blob([JSON.stringify(exportGeoJSON(state), null, 2)], {
      type: "application/geo+json",
    });
    FileSaver.saveAs(blob, state.flight_details.flight_id + ".geojson");
    handleClose();
  };

  const exportAll = () => {
    handleDownloadBrAPIRequest();
    exportTableAsCSV();
    exportMetadataAsCSV();
    exportShapefile();
    plotMapRef.current?.exportPlotImages();
    handleClose();
  };

  const handleDownloadBrAPIRequest = () => {
    FileSaver.saveAs(
      new Blob([responseData], { type: "text/plain;charset=utf-8" }),
      "response.txt"
    );
  };


  return (
    <Box
      sx={{
        p: 2,
        overflowY: "auto", // enable vertical scrolling if the table's content exceeds the container
        maxHeight: "100%", // ensures the table container doesn't exceed its parent height
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Your Plot
          </Typography>
          <Typography variant="body1" gutterBottom>
            Your plot is now ready. You can see the map data here, and export a
            full data set with the button below.
          </Typography>
        </Box>
        <PSAFigmaButton
          text="Export Map and Data"
          buttonType="LightButton"
          buttonSx={{ backgroundColor: "#516B42" }}
          textSx={{ color: "white" }}
          onClick={handleClick}
          icon={<ExpandMoreIcon sx={{ color: "white" }} />}
          rightIcon={true}
        />
        <Menu
          id="basic-menu"
          anchorEl={anchorEl}
          open={open}
          onClose={handleClose}
          MenuListProps={{ "aria-labelledby": "basic-button" }}
          slotProps={{
            paper: {
              sx: {
                width: anchorEl ? `${anchorEl.offsetWidth}px` : "auto",
                backgroundColor: "rgba(240,247,235)",
              },
            },
          }}
        >
          <MenuItem onClick={() => { handleClose(); setOpenDialog(true); }}>
            EXPORT TABLE AS BRAPI REQUEST
          </MenuItem>
          <MenuItem onClick={exportTableAsCSV}>EXPORT TABLE AS CSV</MenuItem>
          <MenuItem onClick={exportMetadataAsCSV}>
            EXPORT METADATA AS CSV
          </MenuItem>
          <MenuItem onClick={() => { handleClose(); plotMapRef.current?.exportPlotImages(); }}>
            EXPORT PLOT IMAGES
          </MenuItem>
          <MenuItem onClick={exportShapefile}>
            EXPORT SHAPEFILE
          </MenuItem>
          <Divider />
          <MenuItem onClick={exportAll}>EXPORT ALL</MenuItem>
        </Menu>
        <Box>
          <Typography variant="body1" gutterBottom>
            Selected Mission
          </Typography>
          <FlightAccordion flightDetails={state.flight_details} />
        </Box>
        <DataGrid
          rows={rows}
          columns={columns}
          autoHeight={true}
          paginationModel={paginationModel}
          onPaginationModelChange={setPaginationModel}
          pageSizeOptions={[10, 25, 50]}
          disableSelectionOnClick
          hideFooterSelectedRowCount
        />
        <Dialog open={openDialog} onClose={handleCloseDialog}>
          <DialogTitle>Export BrAPI Request</DialogTitle>
          <DialogContent dividers>
            <pre>
              <code>{responseData}</code>
            </pre>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleDownloadBrAPIRequest} color="primary">
              Download
            </Button>
            <Button onClick={handleCloseDialog} color="primary">
              Close
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Box>
  );
};

export default PlotTable;
